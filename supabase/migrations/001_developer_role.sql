-- Step 1: run this alone (a new enum value cannot be used in the same transaction).
alter type public.user_role add value if not exists 'developer';
