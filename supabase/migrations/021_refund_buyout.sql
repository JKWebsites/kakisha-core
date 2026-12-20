-- Money back to the client (refund) and money gained from selling the product or reusing
-- the materials elsewhere (buyout) on cancelled/problem orders. Dated entries like income/material.
alter table public.orders add column if not exists refund_due numeric(12,2) not null default 0 check (refund_due >= 0);
alter table public.orders add column if not exists buyout_due numeric(12,2) not null default 0 check (buyout_due >= 0);

alter table public.order_entries drop constraint if exists order_entries_kind_check;
alter table public.order_entries add constraint order_entries_kind_check
  check (kind in ('income', 'material', 'refund', 'buyout'));

-- Only managers set cancelled/problem or the two amounts. The one-step rule stays for the
-- original five statuses (the new ones sit after them in the list and must not count as a step).
create or replace function public.restrict_specialist_updates() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  steps public.order_status[] := enum_range(null::public.order_status);
begin
  if not public.is_manager() and coalesce(current_setting('app.claiming', true), '') <> '1' then
    if (new.name, new.customer_name, new.description, new.price, new.expenses, new.paid, new.salary_final, new.started_at, new.shipped_at, new.materials_done, new.refund_due, new.buyout_due, new.salary_percent, new.currency, new.deadline, new.assigned_to)
       is distinct from
       (old.name, old.customer_name, old.description, old.price, old.expenses, old.paid, old.salary_final, old.started_at, old.shipped_at, old.materials_done, old.refund_due, old.buyout_due, old.salary_percent, old.currency, old.deadline, old.assigned_to) then
      raise exception 'Specialists can only change status and notes';
    end if;
    if new.status is distinct from old.status then
      if new.status in ('cancelled', 'problem') or old.status in ('cancelled', 'problem') then
        raise exception 'Only managers can cancel or reopen an order';
      end if;
      if new.status = 'backlog'
         or abs(array_position(steps, new.status) - array_position(steps, old.status)) <> 1 then
        raise exception 'Orders move one step at a time';
      end if;
    end if;
  end if;
  return new;
end $$;

-- A worker's numbers ignore cancelled/problem orders.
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
          and o.status not in ('cancelled', 'problem')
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
        where assigned_to = me and status not in ('shipped', 'cancelled', 'problem') and salary_percent > 0
        group by currency
      ) e), '[]'::jsonb),
    'active', (select count(*) from public.orders
               where assigned_to = me and status not in ('shipped', 'cancelled', 'problem')),
    'overdue', (select count(*) from public.orders
                where assigned_to = me and status not in ('shipped', 'cancelled', 'problem')
                  and deadline < current_date),
    'agreement', (select jsonb_build_object('type', s.type, 'value', s.value)
                  from public.salary_agreements s where s.employee_id = me)
  );
end $$;

revoke all on function public.specialist_report(timestamptz, timestamptz) from public, anon;
grant execute on function public.specialist_report(timestamptz, timestamptz) to authenticated;
