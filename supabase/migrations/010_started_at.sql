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
