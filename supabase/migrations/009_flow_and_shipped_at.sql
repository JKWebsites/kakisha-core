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
