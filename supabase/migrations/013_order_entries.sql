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
