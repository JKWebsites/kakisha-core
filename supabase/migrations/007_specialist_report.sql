-- Report for the signed-in specialist: own numbers, own earnings, and a team comparison
-- that exposes ONLY order counts of the other specialists (no prices, no salaries).
-- security definer lets it count other people's orders that row-level security hides.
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
        select currency, sum(price * salary_percent / 100) as amount
        from public.orders
        where assigned_to = me and status = 'shipped' and salary_percent > 0
          and created_at >= p_from and created_at <= p_to
        group by currency
      ) e), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('currency', e.currency, 'amount', e.amount))
      from (
        select currency, sum(price * salary_percent / 100) as amount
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
