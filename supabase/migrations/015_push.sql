-- Push notifications: one row per phone that signed in, plus a lock so reminders go out once a day.
create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
-- No policies: the app uses the two functions below, the server uses the service role.
revoke all on public.push_tokens from anon, authenticated;

create or replace function public.register_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  insert into public.push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = auth.uid(), updated_at = now();
$$;

create or replace function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;
revoke all on function public.register_push_token(text), public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text), public.unregister_push_token(text) to authenticated;

create table if not exists public.reminder_runs (day date primary key, ran_at timestamptz not null default now());
alter table public.reminder_runs enable row level security;
revoke all on public.reminder_runs from anon, authenticated;

-- The reminder function runs as service_role, which needs explicit access in this project.
grant select on public.orders, public.profiles to service_role;
grant select, insert, delete on public.push_tokens to service_role;
grant select, insert on public.reminder_runs to service_role;
