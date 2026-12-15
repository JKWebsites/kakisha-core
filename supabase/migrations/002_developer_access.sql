-- Step 2: run after step 1. Developers get manager-level database access.
create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('manager', 'developer')
  );
$$;

-- Make yourself developer (replace the email):
-- update public.profiles set role = 'developer', full_name = 'Your Name' where email = 'you@example.com';
