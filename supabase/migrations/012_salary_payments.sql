-- Salary actually handed to a worker for an order (advances and the final settlement).
-- The salary itself stays an expense of the order; these rows only record when it was paid.
create table public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  -- restrict: an order or worker with recorded money cannot be deleted by accident
  order_id uuid not null references public.orders (id) on delete restrict,
  employee_id uuid not null references public.profiles (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null check (currency in ('GEL', 'USD', 'EUR')),
  note text not null default '',
  paid_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index salary_payments_order_idx on public.salary_payments (order_id);

revoke all on public.salary_payments from anon, authenticated;
grant select, insert, delete on public.salary_payments to authenticated;
alter table public.salary_payments enable row level security;
create policy "managers manage salary payments" on public.salary_payments
  for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy "workers read own salary payments" on public.salary_payments
  for select to authenticated using (employee_id = auth.uid());
