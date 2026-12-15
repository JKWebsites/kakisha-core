-- Run once on projects created before this grant was added to schema.sql.
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
