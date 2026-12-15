-- Creates a login with a role in one go (run in the Supabase SQL Editor).
-- 1) Change the three values in `params`. 2) Run PART 1, then PART 2.
-- Do NOT save this query in the editor with a real password in it (query history keeps it),
-- and never commit a real password. Prefer a one-off password the person changes after login.
-- Alternative without SQL: Authentication -> Users -> Add user (tick Auto Confirm User),
-- then run only PART 2.

-- PART 1: the login
with params as (
  select 'person@example.com'::text as email,
         'CHANGE_ME_long_password'::text as password,
         'Full Name'::text as full_name
), new_user as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
         p.email, extensions.crypt(p.password, extensions.gen_salt('bf')), now(),
         '{"provider":"email","providers":["email"]}'::jsonb,
         jsonb_build_object('full_name', p.full_name), now(), now(), '', '', '', ''
  from params p
  where not exists (select 1 from auth.users u where u.email = p.email)
  returning id, email
)
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text,
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from new_user;

-- PART 2: the role (manager | specialist | developer) and name
update public.profiles
   set role = 'manager', full_name = 'Full Name'
 where email = 'person@example.com';

select id, email, full_name, role from public.profiles order by email;
