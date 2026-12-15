-- Expenses per order (same currency as price). Profit = price - expenses.
alter table public.orders
  add column if not exists expenses numeric(12, 2) not null default 0 check (expenses >= 0);

-- Specialists must not change expenses either.
create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
  end if;
  return new;
end $$;
