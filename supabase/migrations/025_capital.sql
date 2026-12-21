-- Capital: money movements that belong to no order (owner withdrawals/deposits, general costs).
-- Managers and the developer only; no editing, mistakes are deleted and re-entered.
create table public.capital_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('withdrawal', 'deposit', 'expense')),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null check (currency in ('GEL', 'USD', 'EUR')),
  category text not null default '',
  note text not null default '',
  entry_date date not null default current_date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index capital_entries_date_idx on public.capital_entries (entry_date);

revoke all on public.capital_entries from anon, authenticated;
grant select, insert, delete on public.capital_entries to authenticated;
alter table public.capital_entries enable row level security;
create policy "managers manage capital entries" on public.capital_entries
  for all to authenticated using (public.is_manager()) with check (public.is_manager());
