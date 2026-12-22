-- Run once in Supabase Dashboard -> SQL Editor.
-- Roles: developer and manager (full access; developer can preview other roles in the UI)
-- and specialist (only orders assigned to them).

create type public.user_role as enum ('manager', 'specialist', 'developer');
create type public.order_status as enum ('backlog', 'todo', 'in_progress', 'review', 'shipped');
create type public.order_currency as enum ('GEL', 'USD', 'EUR');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role public.user_role not null default 'specialist'
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  customer_name text not null,
  description text not null default '',
  price numeric(12, 2) not null default 0 check (price >= 0),
  expenses numeric(12, 2) not null default 0 check (expenses >= 0),
  salary_percent numeric(5, 2) not null default 0 check (salary_percent >= 0 and salary_percent <= 100),
  currency public.order_currency not null default 'GEL',
  deadline date,
  status public.order_status not null default 'backlog',
  assigned_to uuid references public.profiles (id) on delete set null,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index orders_assigned_to_idx on public.orders (assigned_to);
create index orders_status_idx on public.orders (status);

-- Every new auth user gets a profile (specialist by default).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- security definer avoids recursive RLS when policies check the caller's role.
create function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('manager', 'developer'));
$$;

-- Table privileges for signed-in users (RLS below still decides which rows).
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.orders to authenticated;

alter table public.profiles enable row level security;
alter table public.orders enable row level security;

create policy "profiles readable by signed-in users" on public.profiles
  for select to authenticated using (true);
create policy "managers update profiles" on public.profiles
  for update to authenticated using (public.is_manager()) with check (public.is_manager());

create policy "managers manage all orders" on public.orders
  for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy "specialists read own orders" on public.orders
  for select to authenticated using (assigned_to = auth.uid());
create policy "specialists update own orders" on public.orders
  for update to authenticated using (assigned_to = auth.uid()) with check (assigned_to = auth.uid());

-- Specialists may change only status and notes of their orders.
create function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
  end if;
  return new;
end $$;
create trigger orders_restrict_specialist before update on public.orders
  for each row execute function public.restrict_specialist_updates();

-- After creating your own user in Authentication, make yourself manager:
-- update public.profiles set role = 'manager', full_name = 'Your Name' where email = 'you@example.com';

-- Agreed pay per employee. Separate table so only managers/developers can read it
-- (public.profiles is readable by every signed-in user).
--   fixed   -> monthly salary (GEL)
--   percent -> share (0-100) of each assigned order's price
create type public.salary_type as enum ('fixed', 'percent');

create table public.salary_agreements (
  employee_id uuid primary key references public.profiles (id) on delete cascade,
  type public.salary_type not null default 'fixed',
  value numeric(12, 2) not null default 0 check (value >= 0),
  check (type <> 'percent' or value <= 100)
);

grant select, insert, update, delete on public.salary_agreements to authenticated;
alter table public.salary_agreements enable row level security;
create policy "managers manage salary agreements" on public.salary_agreements
  for all to authenticated using (public.is_manager()) with check (public.is_manager());

-- Specialist analytics report (see migrations/007_specialist_report.sql)
-- Report for the signed-in specialist: own numbers, own earnings, and a team comparison
-- that exposes ONLY order counts of the other specialists (no prices, no salaries).
-- security definer lets it count other people's orders that row-level security hides.
create or replace function public.specialist_report(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not authenticated';
  end if;
  return jsonb_build_object(
    'team', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', t.id, 'name', t.full_name, 'total', t.total, 'done', t.done)
        order by t.done desc, t.total desc, t.full_name)
      from (
        select p.id, p.full_name,
               count(o.id) as total,
               count(o.id) filter (where o.status = 'shipped') as done
        from public.profiles p
        left join public.orders o
          on o.assigned_to = p.id and o.created_at >= p_from and o.created_at <= p_to
        where p.role = 'specialist'
        group by p.id, p.full_name
      ) t), '[]'::jsonb),
    'earned', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(price * salary_percent / 100) as amount
        from public.orders
        where assigned_to = me and status = 'shipped' and salary_percent > 0
          and created_at >= p_from and created_at <= p_to
        group by currency
      ) e), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(price * salary_percent / 100) as amount
        from public.orders
        where assigned_to = me and status <> 'shipped' and salary_percent > 0
        group by currency
      ) e), '[]'::jsonb),
    'active', (select count(*) from public.orders where assigned_to = me and status <> 'shipped'),
    'overdue', (select count(*) from public.orders
                where assigned_to = me and status <> 'shipped' and deadline < current_date),
    'agreement', (select jsonb_build_object('type', s.type, 'value', s.value)
                  from public.salary_agreements s where s.employee_id = me)
  );
end $$;

revoke all on function public.specialist_report(timestamptz, timestamptz) from public, anon;
grant execute on function public.specialist_report(timestamptz, timestamptz) to authenticated;

-- Claiming unassigned orders (see migrations/008_claim_order.sql; replaces the specialist
-- read policy and the restrict_specialist_updates function defined above)
-- Unassigned orders can be taken by a specialist (dragging them into "in progress").
-- 1) Specialists may SEE unassigned orders next to their own.
drop policy if exists "specialists read own orders" on public.orders;
create policy "specialists read own and unassigned orders" on public.orders
  for select to authenticated using (assigned_to = auth.uid() or assigned_to is null);

-- 2) The edit-limit trigger lets claim_order() through (it sets a transaction-local flag).
create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
  end if;
  return new;
end $$;

-- 3) Atomic claim: only while nobody has the order. Assigns the caller, moves it to
--    in progress and locks in the caller's current percent agreement.
create or replace function public.claim_order(p_order uuid) returns void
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
     set assigned_to = me, status = 'in_progress', salary_percent = coalesce(pct, 0)
   where id = p_order and assigned_to is null;
  if not found then
    raise exception 'Order is already taken';
  end if;
end $$;

revoke all on function public.claim_order(uuid) from public, anon;
grant execute on function public.claim_order(uuid) to authenticated;

-- Flow rules, shipped_at and claim into "to do" (see migrations/009_flow_and_shipped_at.sql;
-- replaces the policy and functions defined above)
-- 1) Remember when an order was shipped (the kanban hides shipped orders after 2 weeks).
alter table public.orders add column if not exists shipped_at timestamptz;
update public.orders set shipped_at = now() where status = 'shipped' and shipped_at is null;

create or replace function public.set_shipped_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'shipped' then
    if tg_op = 'INSERT' or old.status is distinct from 'shipped' then
      new.shipped_at := now();
    else
      new.shipped_at := old.shipped_at; -- nobody can rewrite it by hand
    end if;
  else
    new.shipped_at := null;
  end if;
  return new;
end $$;
drop trigger if exists orders_set_shipped_at on public.orders;
create trigger orders_set_shipped_at before insert or update on public.orders
  for each row execute function public.set_shipped_at();

-- 2) Specialists see unassigned orders only while they sit in the backlog.
drop policy if exists "specialists read own and unassigned orders" on public.orders;
create policy "specialists read own and unassigned orders" on public.orders
  for select to authenticated
  using (assigned_to = auth.uid() or (assigned_to is null and status = 'backlog'));

-- 3) Specialists keep the flow: one step at a time, never back into the backlog.
--    (claim_order below is the only way to take an order, and sets app.claiming.)
create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;

-- 4) Taking an unassigned backlog order: assigns the caller, moves it to "to do" and
--    locks in the caller's current percent agreement.
create or replace function public.claim_order(p_order uuid) returns void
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

-- Work start time, so a finished order can show how long it took (shipped_at - started_at).
-- started_at is stamped when an order leaves backlog/todo for in_progress or review.
-- Orders that were already under way before this migration keep NULL (unknown).
alter table public.orders add column if not exists started_at timestamptz;

create or replace function public.set_shipped_at() returns trigger
language plpgsql as $$
begin
  -- end date
  if new.status = 'shipped' then
    if tg_op = 'INSERT' or old.status is distinct from 'shipped' then
      new.shipped_at := now();
    else
      new.shipped_at := old.shipped_at; -- nobody can rewrite it by hand
    end if;
  else
    new.shipped_at := null;
  end if;

  -- work start
  if new.status in ('backlog', 'todo') then
    new.started_at := null;
  elsif tg_op = 'INSERT' then
    new.started_at := case when new.status in ('in_progress', 'review') then now() end;
  elsif old.started_at is null and old.status in ('backlog', 'todo')
        and new.status in ('in_progress', 'review') then
    new.started_at := now();
  else
    new.started_at := old.started_at;
  end if;
  return new;
end $$;

-- Money already received for an order (advance and later payments), same currency as price.
-- What is still to collect is price - paid.
alter table public.orders add column if not exists paid numeric(12,2) not null default 0 check (paid >= 0);

-- Specialists may not change it.
create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.paid, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.paid, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;

-- Salary actually handed to a worker for an order (advances and the final settlement).
-- The salary itself stays an expense of the order; these rows only record when it was paid.
create table public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  -- restrict: an order or worker with recorded money cannot be deleted by accident
  order_id uuid not null references public.orders (id) on delete restrict,
  employee_id uuid not null references public.profiles (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null check (currency in ('GEL', 'USD', 'EUR')),
  note text not null default '',
  paid_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index salary_payments_order_idx on public.salary_payments (order_id);

revoke all on public.salary_payments from anon, authenticated;
grant select, insert, delete on public.salary_payments to authenticated;
alter table public.salary_payments enable row level security;
create policy "managers manage salary payments" on public.salary_payments
  for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy "workers read own salary payments" on public.salary_payments
  for select to authenticated using (employee_id = auth.uid());

-- Dated money movements of an order: what the client gave and what was spent on materials.
create table public.order_entries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  kind text not null check (kind in ('income', 'material')),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null check (currency in ('GEL', 'USD', 'EUR')),
  note text not null default '',
  paid_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index order_entries_order_idx on public.order_entries (order_id);

revoke all on public.order_entries from anon, authenticated;
grant select, insert, delete on public.order_entries to authenticated;
alter table public.order_entries enable row level security;
create policy "managers manage order entries" on public.order_entries
  for all to authenticated using (public.is_manager()) with check (public.is_manager());

-- Amounts already typed in become one entry each, dated when the order was taken.
-- Runs before the sync trigger exists, so orders are not touched.
insert into public.order_entries (order_id, kind, amount, currency, paid_on)
select id, 'income', paid, currency::text, (created_at at time zone 'Asia/Tbilisi')::date
from public.orders where paid > 0;

-- orders.paid stays as the running total of the income entries.
create function public.sync_order_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  target uuid := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
begin
  update public.orders
     set paid = coalesce((select sum(amount) from public.order_entries
                          where order_id = target and kind = 'income'), 0)
   where id = target;
  return null;
end $$;
create trigger order_entries_sync_paid
  after insert or delete on public.order_entries
  for each row execute function public.sync_order_paid();

-- "Close salary": the agreed final salary of an order, when it differs from price x percent.
-- Null means the percent applies.
alter table public.orders add column if not exists salary_final numeric(12,2) check (salary_final >= 0);

-- A new assignee starts again from the percent.
create or replace function public.reset_salary_final() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.assigned_to is distinct from old.assigned_to then
    new.salary_final := null;
  end if;
  return new;
end $$;
drop trigger if exists orders_reset_salary_final on public.orders;
create trigger orders_reset_salary_final before update on public.orders
  for each row execute function public.reset_salary_final();

create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.paid, new.salary_final, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.paid, old.salary_final, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;

create or replace function public.specialist_report(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not authenticated';
  end if;
  return jsonb_build_object(
    'team', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', t.id, 'name', t.full_name, 'total', t.total, 'done', t.done)
        order by t.done desc, t.total desc, t.full_name)
      from (
        select p.id, p.full_name,
               count(o.id) as total,
               count(o.id) filter (where o.status = 'shipped') as done
        from public.profiles p
        left join public.orders o
          on o.assigned_to = p.id and o.created_at >= p_from and o.created_at <= p_to
        where p.role = 'specialist'
        group by p.id, p.full_name
      ) t), '[]'::jsonb),
    'earned', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(coalesce(salary_final, price * salary_percent / 100)) as amount
        from public.orders
        where assigned_to = me and status = 'shipped' and salary_percent > 0
          and created_at >= p_from and created_at <= p_to
        group by currency
      ) e), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(coalesce(salary_final, price * salary_percent / 100)) as amount
        from public.orders
        where assigned_to = me and status <> 'shipped' and salary_percent > 0
        group by currency
      ) e), '[]'::jsonb),
    'active', (select count(*) from public.orders where assigned_to = me and status <> 'shipped'),
    'overdue', (select count(*) from public.orders
                where assigned_to = me and status <> 'shipped' and deadline < current_date),
    'agreement', (select jsonb_build_object('type', s.type, 'value', s.value)
                  from public.salary_agreements s where s.employee_id = me)
  );
end $$;

revoke all on function public.specialist_report(timestamptz, timestamptz) from public, anon;
grant execute on function public.specialist_report(timestamptz, timestamptz) to authenticated;

-- Push notifications: one row per phone that signed in, plus a lock so reminders go out once a day.
create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
-- No policies: the app uses the two functions below, the server uses the service role.
revoke all on public.push_tokens from anon, authenticated;

create or replace function public.register_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  insert into public.push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = auth.uid(), updated_at = now();
$$;

create or replace function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;
revoke all on function public.register_push_token(text), public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text), public.unregister_push_token(text) to authenticated;

create table if not exists public.reminder_runs (day date primary key, ran_at timestamptz not null default now());
alter table public.reminder_runs enable row level security;
revoke all on public.reminder_runs from anon, authenticated;

-- The reminder function runs as service_role, which needs explicit access in this project.
grant select on public.orders, public.profiles to service_role;
grant select, insert, delete on public.push_tokens to service_role;
grant select, insert on public.reminder_runs to service_role;

-- In-app notification list. The daily reminder function writes one row per order and person.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  order_id uuid references public.orders (id) on delete cascade,
  title text not null default '',
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;

drop policy if exists "read own notifications" on public.notifications;
create policy "read own notifications" on public.notifications
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "mark own notifications read" on public.notifications;
create policy "mark own notifications read" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, delete on public.notifications to service_role;

-- Editable work start date, and a flag that all materials of an order are bought.
alter table public.orders add column if not exists materials_done boolean not null default false;

-- started_at: a manager may set it (new orders default to the day they are added, by the app);
-- it is no longer wiped when an order goes back to backlog/todo. If it is empty, it is still
-- stamped automatically when work begins.
create or replace function public.set_shipped_at() returns trigger
language plpgsql as $$
begin
  -- end date
  if new.status = 'shipped' then
    if tg_op = 'INSERT' or old.status is distinct from 'shipped' then
      new.shipped_at := now();
    else
      new.shipped_at := old.shipped_at; -- nobody can rewrite it by hand
    end if;
  else
    new.shipped_at := null;
  end if;

  -- work start
  if tg_op = 'INSERT' then
    new.started_at := coalesce(new.started_at, case when new.status in ('in_progress', 'review') then now() end);
  elsif new.started_at is distinct from old.started_at then
    null; -- edited by hand: keep what was sent
  elsif old.started_at is null and old.status in ('backlog', 'todo')
        and new.status in ('in_progress', 'review') then
    new.started_at := now();
  end if;
  return new;
end $$;

create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.paid, new.salary_final, new.started_at, new.materials_done, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.paid, old.salary_final, old.started_at, old.materials_done, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;
-- started_at now means the day the order was TAKEN (not when work began).
-- New orders get now() unless a date is given; nothing re-stamps it on status moves.
create or replace function public.set_shipped_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'shipped' then
    if tg_op = 'INSERT' or old.status is distinct from 'shipped' then
      new.shipped_at := now();
    else
      new.shipped_at := old.shipped_at;
    end if;
  else
    new.shipped_at := null;
  end if;

  new.started_at := coalesce(new.started_at, case when tg_op = 'INSERT' then now() else old.created_at end);
  return new;
end $$;

-- orders that never had a date take the day they were added
update public.orders set started_at = created_at where started_at is null;

-- The end date (shipped_at) is still stamped automatically, but a manager may now edit it.
-- Specialists cannot (the guard compares it), and it is cleared when an order is not finished.
create or replace function public.set_shipped_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'shipped' then
    if tg_op = 'INSERT' or old.status is distinct from 'shipped' then
      new.shipped_at := coalesce(new.shipped_at, now());
    else
      new.shipped_at := coalesce(new.shipped_at, old.shipped_at);
    end if;
  else
    new.shipped_at := null;
  end if;

  new.started_at := coalesce(new.started_at, case when tg_op = 'INSERT' then now() else old.created_at end);
  return new;
end $$;

create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.paid, new.salary_final, new.started_at, new.shipped_at, new.materials_done, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.paid, old.salary_final, old.started_at, old.shipped_at, old.materials_done, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;

-- Two more order statuses: cancelled and problem. Both are "dead" for the numbers:
-- they are not expected income/expenses/salary any more. Run the first line alone
-- (a new enum value cannot be used in the same transaction that adds it).
alter type public.order_status add value if not exists 'cancelled';
alter type public.order_status add value if not exists 'problem';

-- Money back to the client (refund) and money gained from selling the product or reusing
-- the materials elsewhere (buyout) on cancelled/problem orders. Dated entries like income/material.
alter table public.orders add column if not exists refund_due numeric(12,2) not null default 0 check (refund_due >= 0);
alter table public.orders add column if not exists buyout_due numeric(12,2) not null default 0 check (buyout_due >= 0);

alter table public.order_entries drop constraint if exists order_entries_kind_check;
alter table public.order_entries add constraint order_entries_kind_check
  check (kind in ('income', 'material', 'refund', 'buyout'));

-- Only managers set cancelled/problem or the two amounts. The one-step rule stays for the
-- original five statuses (the new ones sit after them in the list and must not count as a step).
create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.paid, new.salary_final, new.started_at, new.shipped_at, new.materials_done, new.refund_due, new.buyout_due, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.paid, old.salary_final, old.started_at, old.shipped_at, old.materials_done, old.refund_due, old.buyout_due, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status in ('cancelled', 'problem') or old.status in ('cancelled', 'problem') then
        raise exception 'Only managers can cancel or reopen an order';
      end if;
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;

-- A worker's numbers ignore cancelled/problem orders.
create or replace function public.specialist_report(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not authenticated';
  end if;
  return jsonb_build_object(
    'team', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', t.id, 'name', t.full_name, 'total', t.total, 'done', t.done)
        order by t.done desc, t.total desc, t.full_name)
      from (
        select p.id, p.full_name,
               count(o.id) as total,
               count(o.id) filter (where o.status = 'shipped') as done
        from public.profiles p
        left join public.orders o
          on o.assigned_to = p.id and o.created_at >= p_from and o.created_at <= p_to
          and o.status not in ('cancelled', 'problem')
        where p.role = 'specialist'
        group by p.id, p.full_name
      ) t), '[]'::jsonb),
    'earned', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(coalesce(salary_final, price * salary_percent / 100)) as amount
        from public.orders
        where assigned_to = me and status = 'shipped' and salary_percent > 0
          and created_at >= p_from and created_at <= p_to
        group by currency
      ) e), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(coalesce(salary_final, price * salary_percent / 100)) as amount
        from public.orders
        where assigned_to = me and status not in ('shipped', 'cancelled', 'problem') and salary_percent > 0
        group by currency
      ) e), '[]'::jsonb),
    'active', (select count(*) from public.orders
               where assigned_to = me and status not in ('shipped', 'cancelled', 'problem')),
    'overdue', (select count(*) from public.orders
                where assigned_to = me and status not in ('shipped', 'cancelled', 'problem')
                  and deadline < current_date),
    'agreement', (select jsonb_build_object('type', s.type, 'value', s.value)
                  from public.salary_agreements s where s.employee_id = me)
  );
end $$;

revoke all on function public.specialist_report(timestamptz, timestamptz) from public, anon;
grant execute on function public.specialist_report(timestamptz, timestamptz) to authenticated;

-- Refund works like planned materials: an amount to return (refund_due), logged returns, and a
-- "returned" flag. Buyout is only a log of amounts, so its target column goes away.
alter table public.orders add column if not exists refund_done boolean not null default false;

create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.paid, new.salary_final, new.started_at, new.shipped_at, new.materials_done, new.refund_due, new.refund_done, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.paid, old.salary_final, old.started_at, old.shipped_at, old.materials_done, old.refund_due, old.refund_done, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status in ('cancelled', 'problem') or old.status in ('cancelled', 'problem') then
        raise exception 'Only managers can cancel or reopen an order';
      end if;
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;

alter table public.orders drop column if exists buyout_due;

-- ===== 023_order_ids.sql =====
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

-- ===== 024_worker_active.sql =====
-- Worker status: active / not active. Only managers can change it (profiles update policy).
alter table public.profiles add column if not exists active boolean not null default true;

-- ===== 025_capital.sql =====
-- Capital: money movements that belong to no order (owner withdrawals/deposits, general costs).
-- Managers and the developer only; no editing, mistakes are deleted and re-entered.
create table public.capital_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('withdrawal', 'deposit', 'expense')),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null check (currency in ('GEL', 'USD', 'EUR')),
  category text not null default '',
  note text not null default '',
  entry_date date not null default current_date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index capital_entries_date_idx on public.capital_entries (entry_date);

revoke all on public.capital_entries from anon, authenticated;
grant select, insert, delete on public.capital_entries to authenticated;
alter table public.capital_entries enable row level security;
create policy "managers manage capital entries" on public.capital_entries
  for all to authenticated using (public.is_manager()) with check (public.is_manager());

-- ===== 026_debts.sql =====
-- Debts: cards, credit lines, loans. Managers and the developer only.
-- Owed = draws + opening balance + entries "paid with" this debt - repayments.
-- Entries paid with a debt leave cash untouched. Fees are cash costs and do not change the balance.
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  kind text not null check (kind in ('card', 'credit_line', 'loan', 'other')),
  currency text not null check (currency in ('GEL', 'USD', 'EUR')),
  credit_limit numeric(12, 2) check (credit_limit is null or credit_limit > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.debt_entries (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts (id) on delete restrict,
  kind text not null check (kind in ('draw', 'repayment', 'fee', 'opening')),
  amount numeric(12, 2) not null check (amount > 0),
  note text not null default '',
  entry_date date not null default current_date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index debt_entries_debt_idx on public.debt_entries (debt_id);

revoke all on public.debts, public.debt_entries from anon, authenticated;
grant select, insert, update, delete on public.debts to authenticated;
grant select, insert, delete on public.debt_entries to authenticated;
alter table public.debts enable row level security;
alter table public.debt_entries enable row level security;
create policy "managers manage debts" on public.debts
  for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy "managers manage debt entries" on public.debt_entries
  for all to authenticated using (public.is_manager()) with check (public.is_manager());

-- "Paid with": material entries, salary payments and general expenses can be paid with a debt.
alter table public.order_entries add column debt_id uuid references public.debts (id) on delete restrict;
alter table public.salary_payments add column debt_id uuid references public.debts (id) on delete restrict;
alter table public.capital_entries add column debt_id uuid references public.debts (id) on delete restrict;
alter table public.order_entries add constraint order_entries_debt_kind_check
  check (debt_id is null or kind = 'material');
alter table public.capital_entries add constraint capital_entries_debt_kind_check
  check (debt_id is null or kind = 'expense');

-- The debt and the entry paid with it must be in the same currency.
create or replace function public.check_debt_currency() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.debt_id is not null
     and (select currency from public.debts where id = new.debt_id) is distinct from new.currency then
    raise exception 'The debt and the entry have different currencies';
  end if;
  return new;
end $$;
create trigger order_entries_debt_currency before insert or update on public.order_entries
  for each row execute function public.check_debt_currency();
create trigger salary_payments_debt_currency before insert or update on public.salary_payments
  for each row execute function public.check_debt_currency();
create trigger capital_entries_debt_currency before insert or update on public.capital_entries
  for each row execute function public.check_debt_currency();

-- Planned payments on debts. Managers and the developer only.
-- 1) A repeating rule on the debt itself: every month on day `due_day`, optional usual amount.
-- 2) One-off planned payments (with an amount) in debt_schedule.
-- 3) debt_schedule also remembers which dates of the repeating rule were paid or skipped (recurring = true).
-- An item is settled when it has an entry or is skipped; deleting the entry makes it pending again.
alter table public.debts
  add column due_day smallint check (due_day between 1 and 31),
  add column due_amount numeric(12, 2) check (due_amount is null or due_amount > 0),
  add column due_kind text not null default 'repayment' check (due_kind in ('repayment', 'fee')),
  add column due_from date,
  add column due_note text not null default '';

create table public.debt_schedule (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts (id) on delete restrict,
  due_date date not null,
  amount numeric(12, 2) check (amount is null or amount > 0),
  kind text not null check (kind in ('repayment', 'fee')),
  note text not null default '',
  recurring boolean not null default false,
  skipped boolean not null default false,
  entry_id uuid references public.debt_entries (id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (debt_id, due_date, recurring)
);
create index debt_schedule_debt_idx on public.debt_schedule (debt_id);

revoke all on public.debt_schedule from anon, authenticated;
grant select, insert, update, delete on public.debt_schedule to authenticated;
alter table public.debt_schedule enable row level security;
create policy "managers manage debt schedule" on public.debt_schedule
  for all to authenticated using (public.is_manager()) with check (public.is_manager());

-- Pay a planned item: creates the real entry and links it in one step (row security applies).
create or replace function public.pay_debt_due(
  p_debt uuid, p_due_date date, p_schedule uuid, p_kind text,
  p_amount numeric, p_entry_date date, p_note text, p_planned numeric
) returns uuid
language plpgsql set search_path = public as $$
declare v_entry uuid;
begin
  insert into public.debt_entries (debt_id, kind, amount, note, entry_date)
  values (p_debt, p_kind, p_amount, coalesce(p_note, ''), p_entry_date)
  returning id into v_entry;
  if p_schedule is not null then
    update public.debt_schedule set entry_id = v_entry where id = p_schedule and debt_id = p_debt;
  else
    insert into public.debt_schedule (debt_id, due_date, amount, kind, recurring, entry_id)
    values (p_debt, p_due_date, p_planned, p_kind, true, v_entry)
    on conflict (debt_id, due_date, recurring)
    do update set entry_id = excluded.entry_id, skipped = false;
  end if;
  return v_entry;
end $$;
revoke all on function public.pay_debt_due(uuid, date, uuid, text, numeric, date, text, numeric) from public, anon;
grant execute on function public.pay_debt_due(uuid, date, uuid, text, numeric, date, text, numeric) to authenticated;
