-- Agreed pay per employee. Separate table so only managers/developers can read it
-- (public.profiles is readable by every signed-in user).
--   fixed   -> monthly salary (GEL)
--   percent -> share (0-100) of each assigned order's price
create type public.salary_type as enum ('fixed', 'percent');

create table public.salary_agreements (
  employee_id uuid primary key references public.profiles (id) on delete cascade,
  type public.salary_type not null default 'fixed',
  value numeric(12, 2) not null default 0 check (value >= 0),
  check (type <> 'percent' or value <= 100)
);

grant select, insert, update, delete on public.salary_agreements to authenticated;
alter table public.salary_agreements enable row level security;
create policy "managers manage salary agreements" on public.salary_agreements
  for all to authenticated using (public.is_manager()) with check (public.is_manager());
