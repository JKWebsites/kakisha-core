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
