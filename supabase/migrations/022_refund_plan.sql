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
