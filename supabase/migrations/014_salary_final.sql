-- "Close salary": the agreed final salary of an order, when it differs from price x percent.
-- Null means the percent applies.
alter table public.orders add column if not exists salary_final numeric(12,2) check (salary_final >= 0);

-- A new assignee starts again from the percent.
create or replace function public.reset_salary_final() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.assigned_to is distinct from old.assigned_to then
    new.salary_final := null;
  end if;
  return new;
end $$;
drop trigger if exists orders_reset_salary_final on public.orders;
create trigger orders_reset_salary_final before update on public.orders
  for each row execute function public.reset_salary_final();

create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.paid, new.salary_final, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.paid, old.salary_final, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;

create or replace function public.specialist_report(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not authenticated';
  end if;
  return jsonb_build_object(
    'team', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', t.id, 'name', t.full_name, 'total', t.total, 'done', t.done)
        order by t.done desc, t.total desc, t.full_name)
      from (
        select p.id, p.full_name,
               count(o.id) as total,
               count(o.id) filter (where o.status = 'shipped') as done
        from public.profiles p
        left join public.orders o
          on o.assigned_to = p.id and o.created_at >= p_from and o.created_at <= p_to
        where p.role = 'specialist'
        group by p.id, p.full_name
      ) t), '[]'::jsonb),
    'earned', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(coalesce(salary_final, price * salary_percent / 100)) as amount
        from public.orders
        where assigned_to = me and status = 'shipped' and salary_percent > 0
          and created_at >= p_from and created_at <= p_to
        group by currency
      ) e), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(coalesce(salary_final, price * salary_percent / 100)) as amount
        from public.orders
        where assigned_to = me and status <> 'shipped' and salary_percent > 0
        group by currency
      ) e), '[]'::jsonb),
    'active', (select count(*) from public.orders where assigned_to = me and status <> 'shipped'),
    'overdue', (select count(*) from public.orders
                where assigned_to = me and status <> 'shipped' and deadline < current_date),
    'agreement', (select jsonb_build_object('type', s.type, 'value', s.value)
                  from public.salary_agreements s where s.employee_id = me)
  );
end $$;

revoke all on function public.specialist_report(timestamptz, timestamptz) from public, anon;
grant execute on function public.specialist_report(timestamptz, timestamptz) to authenticated;
