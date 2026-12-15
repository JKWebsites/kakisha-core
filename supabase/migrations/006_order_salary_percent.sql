-- Percent of the price paid to the assignee, locked in on the order itself so that later
-- changes to an employee's agreement don't rewrite past orders.
alter table public.orders
  add column if not exists salary_percent numeric(5, 2) not null default 0
  check (salary_percent >= 0 and salary_percent <= 100);

-- Backfill: lock in the current percent agreement for orders that already have an assignee.
update public.orders o
   set salary_percent = s.value
  from public.salary_agreements s
 where s.employee_id = o.assigned_to and s.type = 'percent';

-- Specialists must not change it.
create or replace function public.restrict_specialist_updates() returns trigger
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
