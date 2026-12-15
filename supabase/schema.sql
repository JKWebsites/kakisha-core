-- Run once in Supabase Dashboard -> SQL Editor.
-- Roles: developer and manager (full access; developer can preview other roles in the UI)
-- and specialist (only orders assigned to them).

create type public.user_role as enum ('manager', 'specialist', 'developer');
create type public.order_status as enum ('backlog', 'todo', 'in_progress', 'review', 'shipped');
create type public.order_currency as enum ('GEL', 'USD', 'EUR');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role public.user_role not null default 'specialist'
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  customer_name text not null,
  description text not null default '',
  price numeric(12, 2) not null default 0 check (price >= 0),
  expenses numeric(12, 2) not null default 0 check (expenses >= 0),
  salary_percent numeric(5, 2) not null default 0 check (salary_percent >= 0 and salary_percent <= 100),
  currency public.order_currency not null default 'GEL',
  deadline date,
  status public.order_status not null default 'backlog',
  assigned_to uuid references public.profiles (id) on delete set null,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index orders_assigned_to_idx on public.orders (assigned_to);
create index orders_status_idx on public.orders (status);

-- Every new auth user gets a profile (specialist by default).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- security definer avoids recursive RLS when policies check the caller's role.
create function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('manager', 'developer'));
$$;

-- Table privileges for signed-in users (RLS below still decides which rows).
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.orders to authenticated;

alter table public.profiles enable row level security;
alter table public.orders enable row level security;

create policy "profiles readable by signed-in users" on public.profiles
  for select to authenticated using (true);
create policy "managers update profiles" on public.profiles
  for update to authenticated using (public.is_manager()) with check (public.is_manager());

create policy "managers manage all orders" on public.orders
  for all to authenticated using (public.is_manager()) with check (public.is_manager());
create policy "specialists read own orders" on public.orders
  for select to authenticated using (assigned_to = auth.uid());
create policy "specialists update own orders" on public.orders
  for update to authenticated using (assigned_to = auth.uid()) with check (assigned_to = auth.uid());

-- Specialists may change only status and notes of their orders.
create function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
  end if;
  return new;
end $$;
create trigger orders_restrict_specialist before update on public.orders
  for each row execute function public.restrict_specialist_updates();

-- After creating your own user in Authentication, make yourself manager:
-- update public.profiles set role = 'manager', full_name = 'Your Name' where email = 'you@example.com';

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
