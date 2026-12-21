-- Worker status: active / not active. Only managers can change it (profiles update policy).
alter table public.profiles add column if not exists active boolean not null default true;
