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
