-- Readable order ids: K-26-0042 (year of the order date, then a counter per year) replace the
-- random uuid as orders.id. The id is set by the database, never editable, never reused.
-- Safety: copies of the four affected tables go to schema backup_before_ids first;
-- everything runs in one transaction (all or nothing).
begin;
select set_config('app.claiming', '1', true);

create schema if not exists backup_before_ids;
create table backup_before_ids.orders as table public.orders;
create table backup_before_ids.salary_payments as table public.salary_payments;
create table backup_before_ids.order_entries as table public.order_entries;
create table backup_before_ids.notifications as table public.notifications;
revoke all on schema backup_before_ids from anon, authenticated;
alter table backup_before_ids.orders enable row level security;
alter table backup_before_ids.salary_payments enable row level security;
alter table backup_before_ids.order_entries enable row level security;
alter table backup_before_ids.notifications enable row level security;

-- old uuid -> new id, numbered by order date inside each year
create temp table id_map on commit drop as
select s.old_id, s.yr,
       'K-' || lpad(s.yr::text, 2, '0') || '-' ||
       lpad((row_number() over (partition by s.yr order by s.d, s.created_at, s.old_id))::text, 4, '0') as new_id
from (select id::text as old_id, created_at, coalesce(started_at, created_at) as d,
             (extract(year from (coalesce(started_at, created_at) at time zone 'Asia/Tbilisi'))::int % 100) as yr
      from public.orders) s;

-- drop every foreign key that points at orders (re-added below)
create temp table dropped_fks on commit drop as
select conrelid::regclass::text as tbl, conname
from pg_constraint where contype = 'f' and confrelid = 'public.orders'::regclass;
do $$
declare r record;
begin
  for r in select tbl, conname from dropped_fks loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

alter table public.orders alter column id drop default;
alter table public.orders alter column id type text using id::text;
alter table public.salary_payments alter column order_id type text using order_id::text;
alter table public.order_entries alter column order_id type text using order_id::text;
alter table public.notifications alter column order_id type text using order_id::text;

-- rewrite ids with the guard/sync triggers off (they are about edits by people)
alter table public.orders disable trigger user;
alter table public.order_entries disable trigger user;
update public.orders o set id = m.new_id from id_map m where o.id = m.old_id;
update public.salary_payments c set order_id = m.new_id from id_map m where c.order_id = m.old_id;
update public.order_entries c set order_id = m.new_id from id_map m where c.order_id = m.old_id;
update public.notifications c set order_id = m.new_id from id_map m where c.order_id = m.old_id;
alter table public.orders enable trigger user;
alter table public.order_entries enable trigger user;

alter table public.salary_payments add constraint salary_payments_order_id_fkey
  foreign key (order_id) references public.orders (id) on update cascade on delete restrict;
alter table public.order_entries add constraint order_entries_order_id_fkey
  foreign key (order_id) references public.orders (id) on update cascade on delete restrict;
alter table public.notifications add constraint notifications_order_id_fkey
  foreign key (order_id) references public.orders (id) on update cascade on delete cascade;

-- counter per year; only the trigger below touches it
create table public.order_counters (yr int primary key, last int not null);
insert into public.order_counters select yr, count(*) from id_map group by yr;
alter table public.order_counters enable row level security;
revoke all on public.order_counters from anon, authenticated;

create or replace function public.assign_order_id() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  yy int := extract(year from (coalesce(new.started_at, now()) at time zone 'Asia/Tbilisi'))::int % 100;
  n int;
begin
  insert into public.order_counters as c (yr, last) values (yy, 1)
    on conflict (yr) do update set last = c.last + 1
    returning c.last into n;
  new.id := 'K-' || lpad(yy::text, 2, '0') || '-' || lpad(n::text, 4, '0');
  return new;
end $$;
drop trigger if exists orders_assign_id on public.orders;
create trigger orders_assign_id before insert on public.orders
  for each row execute function public.assign_order_id();

create or replace function public.keep_order_id() returns trigger
language plpgsql as $$
begin
  if new.id is distinct from old.id then
    raise exception 'The order id cannot be changed';
  end if;
  return new;
end $$;
drop trigger if exists orders_keep_id on public.orders;
create trigger orders_keep_id before update on public.orders
  for each row execute function public.keep_order_id();

-- functions that carried the uuid type
create or replace function public.sync_order_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  target text := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
begin
  update public.orders
     set paid = coalesce((select sum(amount) from public.order_entries
                          where order_id = target and kind = 'income'), 0)
   where id = target;
  return null;
end $$;

drop function if exists public.claim_order(uuid);
create or replace function public.claim_order(p_order text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  pct numeric := 0;
begin
  if me is null then
    raise exception 'not authenticated';
  end if;
  select case when s.type = 'percent' then s.value else 0 end into pct
    from public.salary_agreements s where s.employee_id = me;
  perform set_config('app.claiming', '1', true);
  update public.orders
     set assigned_to = me, status = 'todo', salary_percent = coalesce(pct, 0)
   where id = p_order and assigned_to is null and status = 'backlog';
  if not found then
    raise exception 'Order is already taken';
  end if;
  perform set_config('app.claiming', '', true); -- the bypass lives for this update only
end $$;
revoke all on function public.claim_order(text) from public, anon;
grant execute on function public.claim_order(text) to authenticated;

commit;
