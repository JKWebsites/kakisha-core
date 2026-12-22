-- Planned payments on debts. Managers and the developer only.
-- 1) A repeating rule on the debt itself: every month on day `due_day`, optional usual amount.
-- 2) One-off planned payments (with an amount) in debt_schedule.
-- 3) debt_schedule also remembers which dates of the repeating rule were paid or skipped (recurring = true).
-- An item is settled when it has an entry or is skipped; deleting the entry makes it pending again.
alter table public.debts
  add column due_day smallint check (due_day between 1 and 31),
  add column due_amount numeric(12, 2) check (due_amount is null or due_amount > 0),
  add column due_kind text not null default 'repayment' check (due_kind in ('repayment', 'fee')),
  add column due_from date,
  add column due_note text not null default '';

create table public.debt_schedule (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts (id) on delete restrict,
  due_date date not null,
  amount numeric(12, 2) check (amount is null or amount > 0),
  kind text not null check (kind in ('repayment', 'fee')),
  note text not null default '',
  recurring boolean not null default false,
  skipped boolean not null default false,
  entry_id uuid references public.debt_entries (id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (debt_id, due_date, recurring)
);
create index debt_schedule_debt_idx on public.debt_schedule (debt_id);

revoke all on public.debt_schedule from anon, authenticated;
grant select, insert, update, delete on public.debt_schedule to authenticated;
alter table public.debt_schedule enable row level security;
create policy "managers manage debt schedule" on public.debt_schedule
  for all to authenticated using (public.is_manager()) with check (public.is_manager());

-- Pay a planned item: creates the real entry and links it in one step (row security applies).
create or replace function public.pay_debt_due(
  p_debt uuid, p_due_date date, p_schedule uuid, p_kind text,
  p_amount numeric, p_entry_date date, p_note text, p_planned numeric
) returns uuid
language plpgsql set search_path = public as $$
declare v_entry uuid;
begin
  insert into public.debt_entries (debt_id, kind, amount, note, entry_date)
  values (p_debt, p_kind, p_amount, coalesce(p_note, ''), p_entry_date)
  returning id into v_entry;
  if p_schedule is not null then
    update public.debt_schedule set entry_id = v_entry where id = p_schedule and debt_id = p_debt;
  else
    insert into public.debt_schedule (debt_id, due_date, amount, kind, recurring, entry_id)
    values (p_debt, p_due_date, p_planned, p_kind, true, v_entry)
    on conflict (debt_id, due_date, recurring)
    do update set entry_id = excluded.entry_id, skipped = false;
  end if;
  return v_entry;
end $$;
revoke all on function public.pay_debt_due(uuid, date, uuid, text, numeric, date, text, numeric) from public, anon;
grant execute on function public.pay_debt_due(uuid, date, uuid, text, numeric, date, text, numeric) to authenticated;
