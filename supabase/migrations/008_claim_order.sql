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
