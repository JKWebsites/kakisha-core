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
