-- Debts: cards, credit lines, loans. Managers and the developer only.
-- Owed = draws + opening balance + entries "paid with" this debt - repayments.
-- Entries paid with a debt leave cash untouched. Fees are cash costs and do not change the balance.
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  kind text not null check (kind in ('card', 'credit_line', 'loan', 'other')),
  currency text not null check (currency in ('GEL', 'USD', 'EUR')),
  credit_limit numeric(12, 2) check (credit_limit is null or credit_limit > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.debt_entries (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts (id) on delete restrict,
  kind text not null check (kind in ('draw', 'repayment', 'fee', 'opening')),
  amount numeric(12, 2) not null check (amount > 0),
  note text not null default '',
  entry_date date not null default current_date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index debt_entries_debt_idx on public.debt_entries (debt_id);

revoke all on public.debts, public.debt_entries from anon, authenticated;
grant select, insert, update, delete on public.debts to authenticated;
grant select, insert, delete on public.debt_entries to authenticated;
alter table public.debts enable row level security;
alter table public.debt_entries enable row level security;
create policy "managers manage debts" on public.debts
  for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy "managers manage debt entries" on public.debt_entries
  for all to authenticated using (public.is_manager()) with check (public.is_manager());

-- "Paid with": material entries, salary payments and general expenses can be paid with a debt.
alter table public.order_entries add column debt_id uuid references public.debts (id) on delete restrict;
alter table public.salary_payments add column debt_id uuid references public.debts (id) on delete restrict;
alter table public.capital_entries add column debt_id uuid references public.debts (id) on delete restrict;
alter table public.order_entries add constraint order_entries_debt_kind_check
  check (debt_id is null or kind = 'material');
alter table public.capital_entries add constraint capital_entries_debt_kind_check
  check (debt_id is null or kind = 'expense');

-- The debt and the entry paid with it must be in the same currency.
create or replace function public.check_debt_currency() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.debt_id is not null
     and (select currency from public.debts where id = new.debt_id) is distinct from new.currency then
    raise exception 'The debt and the entry have different currencies';
  end if;
  return new;
end $$;
create trigger order_entries_debt_currency before insert or update on public.order_entries
  for each row execute function public.check_debt_currency();
create trigger salary_payments_debt_currency before insert or update on public.salary_payments
  for each row execute function public.check_debt_currency();
create trigger capital_entries_debt_currency before insert or update on public.capital_entries
  for each row execute function public.check_debt_currency();
