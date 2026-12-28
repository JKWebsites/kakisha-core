import type {
  CapitalEntry,
  CapitalInput,
  Debt,
  DebtEntry,
  DebtEntryInput,
  DebtInput,
  DebtScheduleInput,
  DebtScheduleRow,
  Employee,
  AppNotification,
  EntryInput,
  Order,
  OrderEntry,
  OrderInput,
  PaymentInput,
  Role,
  SalaryPayment,
  SalaryType,
  SpecialistReport,
} from '@/types'
import type { DueItem } from './due'
import { buildSpecialistReport } from './report'
import { percentFor } from './utils'
import { seedEmployees, seedOrders } from './mock'
import { supabase } from './supabase'
import { t } from './strings'

const KEY_ORDERS = 'kakisha.orders'

/** Demo twin of the database trigger: K-<year>-<counter per year>, year of the order date. */
function nextOrderId(list: Order[], startedAt?: string | null): string {
  const yy = String(new Date(startedAt ?? Date.now()).getFullYear() % 100).padStart(2, '0')
  const used = list
    .map((o) => /^K-(\d{2})-(\d+)$/.exec(o.id))
    .filter((m): m is RegExpExecArray => !!m && m[1] === yy)
    .map((m) => Number(m[2]))
  return `K-${yy}-${String(Math.max(0, ...used) + 1).padStart(4, '0')}`
}
const KEY_EMPLOYEES = 'kakisha.employees'
const KEY_PAYMENTS = 'kakisha.payments'
const noPayments = (): SalaryPayment[] => []
const KEY_ENTRIES = 'kakisha.entries'
const KEY_CAPITAL = 'kakisha.capital'
const noCapital = (): CapitalEntry[] => []
const KEY_DEBTS = 'kakisha.debts'
const KEY_DEBT_ENTRIES = 'kakisha.debtEntries'
const KEY_DEBT_SCHEDULE = 'kakisha.debtSchedule'
const KEY_NOTES = 'kakisha.notifications'
const seedNotes = (): AppNotification[] => [
  ['K-26-0001', '2 დღით გადაცილებულია', 0],
  ['K-26-0002', 'დარჩა 2 დღე', 1],
  ['K-26-0003', 'ვადა დღეს', 2],
].map(([order_id, text, n]) => {
  const name = seedOrders().find((x) => x.id === order_id)?.name ?? ''
  return {
    id: `n${n}`,
    user_id: 'e0',
    order_id: order_id as string,
    title: 'შეხსენება',
    body: `${name} — ${text}`,
    created_at: new Date(Date.now() - (n as number) * 3_600_000).toISOString(),
    read_at: null,
  }
})
const seedEntries = (): OrderEntry[] =>
  seedOrders()
    .filter((o) => o.paid > 0)
    .map((o) => ({
      id: `in-${o.id}`,
      order_id: o.id,
      kind: 'income',
      amount: o.paid,
      currency: o.currency,
      note: '',
      paid_on: o.created_at.slice(0, 10),
      created_at: o.created_at,
    }))

/** Demo-mode twin of the trigger that keeps orders.paid in step with the income entries. */
const syncPaid = (orderId: string, entries: OrderEntry[]) => {
  const paid = entries
    .filter((e) => e.order_id === orderId && e.kind === 'income')
    .reduce((s, e) => s + e.amount, 0)
  write(
    KEY_ORDERS,
    read<Order>(KEY_ORDERS, seedOrders).map((o) => (o.id === orderId ? { ...o, paid } : o)),
  )
}

const read = <T>(key: string, seed: () => T[]): T[] => {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as T[]
  } catch {
    /* fall through to seed */
  }
  const data = seed()
  write(key, data)
  return data
}
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable */
  }
}

/** Demo-mode twin of the database trigger that stamps when an order was shipped. */
const shippedAt = (prev: Order | undefined, status: Order['status'], given?: string | null) =>
  status !== 'shipped'
    ? null
    : (given ?? (prev?.status === 'shipped' ? prev.shipped_at : null) ?? new Date().toISOString())

/** Demo-mode twin of the same trigger's work-start rule. */
/** The day the order was taken: today unless a date is given; status moves never change it. */
const startedAt = (prev: Order | undefined, given?: string | null) =>
  given ?? prev?.started_at ?? prev?.created_at ?? new Date().toISOString()

const stamps = (
  prev: Order | undefined,
  status: Order['status'],
  given?: string | null,
  givenEnd?: string | null,
) => ({
  shipped_at: shippedAt(prev, status, givenEnd),
  started_at: startedAt(prev, given),
})

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message)
}

const normalize = (r: Order): Order => ({
  ...r,
  price: Number(r.price),
  expenses: Number(r.expenses ?? 0),
  paid: Number(r.paid ?? 0),
  salary_percent: Number(r.salary_percent ?? 0),
  salary_final: r.salary_final == null ? null : Number(r.salary_final),
  materials_done: Boolean(r.materials_done),
  refund_due: Number(r.refund_due ?? 0),
  refund_done: Boolean(r.refund_done),
  shipped_at: r.shipped_at ?? null,
  started_at: r.started_at ?? null,
  description: r.description ?? '',
  notes: r.notes ?? '',
})

export const repo = {
  async listOrders(): Promise<Order[]> {
    if (!supabase) return read<Order>(KEY_ORDERS, seedOrders).map(normalize)
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
    fail(error)
    return (data as Order[]).map(normalize)
  },

  async saveOrder(input: OrderInput, id?: string): Promise<void> {
    if (!supabase) {
      const list = read<Order>(KEY_ORDERS, seedOrders)
      if (id) {
        write(
          KEY_ORDERS,
          list.map((o) =>
            o.id === id
              ? {
                  ...o,
                  ...input,
                  salary_final: input.assigned_to === o.assigned_to ? o.salary_final : null,
                  ...stamps(o, input.status, input.started_at, input.shipped_at),
                }
              : o,
          ),
        )
      } else {
        const created: Order = {
          ...input,
          paid: 0,
          salary_final: null,
          materials_done: false,
          refund_done: false,
          id: nextOrderId(list, input.started_at),
          created_at: new Date().toISOString(),
          ...stamps(undefined, input.status, input.started_at, input.shipped_at),
        }
        write(KEY_ORDERS, [created, ...list])
      }
      return
    }
    const q = id
      ? supabase.from('orders').update(input).eq('id', id)
      : supabase.from('orders').insert(input)
    fail((await q).error)
  },

  /** Marks that everything due to the client was returned (or not). */
  async setRefundDone(id: string, done: boolean): Promise<void> {
    if (!supabase) {
      const list = read<Order>(KEY_ORDERS, seedOrders)
      write(KEY_ORDERS, list.map((o) => (o.id === id ? { ...o, refund_done: done } : o)))
      return
    }
    fail((await supabase.from('orders').update({ refund_done: done }).eq('id', id)).error)
  },

  /** Marks that all materials of an order are bought (or not). */
  async setMaterialsDone(id: string, done: boolean): Promise<void> {
    if (!supabase) {
      const list = read<Order>(KEY_ORDERS, seedOrders)
      write(KEY_ORDERS, list.map((o) => (o.id === id ? { ...o, materials_done: done } : o)))
      return
    }
    fail((await supabase.from('orders').update({ materials_done: done }).eq('id', id)).error)
  },

  /** Closes an order's salary at the agreed amount; null reopens it. */
  async setSalaryFinal(id: string, amount: number | null): Promise<void> {
    if (!supabase) {
      const list = read<Order>(KEY_ORDERS, seedOrders)
      write(KEY_ORDERS, list.map((o) => (o.id === id ? { ...o, salary_final: amount } : o)))
      return
    }
    fail((await supabase.from('orders').update({ salary_final: amount }).eq('id', id)).error)
  },

  async setStatus(id: string, status: Order['status']): Promise<void> {
    if (!supabase) {
      const list = read<Order>(KEY_ORDERS, seedOrders)
      write(
        KEY_ORDERS,
        list.map((o) => (o.id === id ? { ...o, status, ...stamps(o, status) } : o)),
      )
      return
    }
    fail((await supabase.from('orders').update({ status }).eq('id', id)).error)
  },

  /**
   * A specialist takes an unassigned backlog order: assigns them, moves it to "to do" and
   * locks in their current percent. Real specialists use the database function (atomic, and the
   * only way they may assign). Demo mode and the developer's preview write directly.
   */
  async claimOrder(id: string, userId: string, asSpecialist: boolean): Promise<void> {
    if (supabase && asSpecialist) {
      fail((await supabase.rpc('claim_order', { p_order: id })).error)
      return
    }
    const employees = await this.listEmployees()
    const percent = percentFor(employees.find((e) => e.id === userId))
    const patch = { assigned_to: userId, status: 'todo' as const, salary_percent: percent }
    if (!supabase) {
      const list = read<Order>(KEY_ORDERS, seedOrders)
      const target = list.find((o) => o.id === id)
      if (!target || target.assigned_to || target.status !== 'backlog') throw new Error('Order is already taken')
      write(KEY_ORDERS, list.map((o) => (o.id === id ? { ...o, ...patch } : o)))
      return
    }
    fail((await supabase.from('orders').update(patch).eq('id', id).is('assigned_to', null).eq('status', 'backlog')).error)
  },

  async deleteOrder(id: string): Promise<void> {
    if (!supabase) {
      // same rule as the database: recorded money blocks deletion
      const hasMoney =
        read<SalaryPayment>(KEY_PAYMENTS, noPayments).some((p) => p.order_id === id) ||
        read<OrderEntry>(KEY_ENTRIES, seedEntries).some((e) => e.order_id === id)
      if (hasMoney) {
        throw new Error(t.payroll.blocksDelete)
      }
      write(
        KEY_ORDERS,
        read<Order>(KEY_ORDERS, seedOrders).filter((o) => o.id !== id),
      )
      return
    }
    const { error } = await supabase.from('orders').delete().eq('id', id)
    if (error?.code === '23503') throw new Error(t.payroll.blocksDelete)
    fail(error)
  },

  /** Own notifications, newest first (row security limits it to the signed-in user). */
  async listNotifications(): Promise<AppNotification[]> {
    if (!supabase) return read<AppNotification>(KEY_NOTES, seedNotes)
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    fail(error)
    return data as AppNotification[]
  },

  /** No ids = mark everything unread as read. */
  async markRead(ids?: string[]): Promise<void> {
    const now = new Date().toISOString()
    if (!supabase) {
      const list = read<AppNotification>(KEY_NOTES, seedNotes)
      write(
        KEY_NOTES,
        list.map((n) => (!n.read_at && (!ids || ids.includes(n.id)) ? { ...n, read_at: now } : n)),
      )
      return
    }
    let q = supabase.from('notifications').update({ read_at: now }).is('read_at', null)
    if (ids) q = q.in('id', ids)
    fail((await q).error)
  },

  async listEntries(): Promise<OrderEntry[]> {
    if (!supabase) return read<OrderEntry>(KEY_ENTRIES, seedEntries)
    const { data, error } = await supabase
      .from('order_entries')
      .select('*')
      .order('paid_on', { ascending: false })
    fail(error)
    return (data as OrderEntry[]).map((e) => ({ ...e, amount: Number(e.amount) }))
  },

  async addEntry(input: EntryInput): Promise<void> {
    if (!supabase) {
      const row = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() }
      const list = [row, ...read<OrderEntry>(KEY_ENTRIES, seedEntries)]
      write(KEY_ENTRIES, list)
      syncPaid(input.order_id, list)
      return
    }
    fail((await supabase.from('order_entries').insert(input)).error)
  },

  async deleteEntry(id: string): Promise<void> {
    if (!supabase) {
      const all = read<OrderEntry>(KEY_ENTRIES, seedEntries)
      const list = all.filter((e) => e.id !== id)
      write(KEY_ENTRIES, list)
      const gone = all.find((e) => e.id === id)
      if (gone) syncPaid(gone.order_id, list)
      return
    }
    fail((await supabase.from('order_entries').delete().eq('id', id)).error)
  },

  /** Owner withdrawals/deposits and general costs. Managers only (RLS). */
  async listCapital(): Promise<CapitalEntry[]> {
    if (!supabase) return read<CapitalEntry>(KEY_CAPITAL, noCapital)
    const { data, error } = await supabase
      .from('capital_entries')
      .select('*')
      .order('entry_date', { ascending: false })
    fail(error)
    return (data as CapitalEntry[]).map((e) => ({ ...e, amount: Number(e.amount) }))
  },

  async addCapital(input: CapitalInput): Promise<void> {
    if (!supabase) {
      const row = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() }
      write(KEY_CAPITAL, [row, ...read<CapitalEntry>(KEY_CAPITAL, noCapital)])
      return
    }
    fail((await supabase.from('capital_entries').insert(input)).error)
  },

  async deleteCapital(id: string): Promise<void> {
    if (!supabase) {
      write(KEY_CAPITAL, read<CapitalEntry>(KEY_CAPITAL, noCapital).filter((e) => e.id !== id))
      return
    }
    fail((await supabase.from('capital_entries').delete().eq('id', id)).error)
  },

  /** Cards, credit lines and loans. Managers only (RLS). */
  async listDebts(): Promise<Debt[]> {
    const fix = (d: Debt): Debt => ({
      ...d,
      credit_limit: d.credit_limit == null ? null : Number(d.credit_limit),
      due_day: d.due_day ?? null,
      due_amount: d.due_amount == null ? null : Number(d.due_amount),
      due_kind: d.due_kind ?? 'repayment',
      due_from: d.due_from ?? null,
      due_note: d.due_note ?? '',
    })
    if (!supabase) return read<Debt>(KEY_DEBTS, () => []).map(fix)
    const { data, error } = await supabase.from('debts').select('*').order('created_at')
    fail(error)
    return (data as Debt[]).map(fix)
  },

  /** `draw` (new loans): the amount received, recorded together with the debt. */
  async saveDebt(input: DebtInput, id?: string, draw?: { amount: number; entry_date: string }): Promise<void> {
    const debtId = id ?? crypto.randomUUID()
    const entry: DebtEntryInput | null = draw ? { ...draw, debt_id: debtId, kind: 'draw', note: '' } : null
    if (!supabase) {
      const list = read<Debt>(KEY_DEBTS, () => [])
      if (id) write(KEY_DEBTS, list.map((d) => (d.id === id ? { ...d, ...input } : d)))
      else write(KEY_DEBTS, [...list, { ...input, id: debtId, created_at: new Date().toISOString() }])
      if (entry) await this.addDebtEntry(entry)
      return
    }
    fail((await (id ? supabase.from('debts').update(input).eq('id', id) : supabase.from('debts').insert({ ...input, id: debtId }))).error)
    if (!entry) return
    const { error } = await supabase.from('debt_entries').insert(entry)
    // no half-saved loan: without its draw the new debt is removed, so saving again is safe
    if (error && !id) await supabase.from('debts').delete().eq('id', debtId)
    fail(error)
  },

  async listSchedule(): Promise<DebtScheduleRow[]> {
    const fix = (r: DebtScheduleRow): DebtScheduleRow => ({ ...r, amount: r.amount == null ? null : Number(r.amount) })
    if (!supabase) return read<DebtScheduleRow>(KEY_DEBT_SCHEDULE, () => []).map(fix)
    const { data, error } = await supabase.from('debt_schedule').select('*').order('due_date')
    fail(error)
    return (data as DebtScheduleRow[]).map(fix)
  },

  async addSchedule(rows: DebtScheduleInput[]): Promise<void> {
    if (!supabase) {
      const made = rows.map((r) => ({ ...r, id: crypto.randomUUID(), created_at: new Date().toISOString() }))
      write(KEY_DEBT_SCHEDULE, [...read<DebtScheduleRow>(KEY_DEBT_SCHEDULE, () => []), ...made])
      return
    }
    fail((await supabase.from('debt_schedule').insert(rows)).error)
  },

  /** Skip one pending payment: a planned row is marked, a repeating date is remembered as skipped. */
  async skipDue(item: DueItem): Promise<void> {
    if (!supabase) {
      const list = read<DebtScheduleRow>(KEY_DEBT_SCHEDULE, () => [])
      if (item.scheduleId) {
        write(KEY_DEBT_SCHEDULE, list.map((r) => (r.id === item.scheduleId ? { ...r, skipped: true } : r)))
      } else {
        const row: DebtScheduleRow = {
          id: crypto.randomUUID(),
          debt_id: item.debtId,
          due_date: item.date,
          amount: item.amount,
          kind: item.kind,
          note: '',
          recurring: true,
          skipped: true,
          entry_id: null,
          created_at: new Date().toISOString(),
        }
        write(KEY_DEBT_SCHEDULE, [...list.filter((r) => !(r.recurring && r.debt_id === item.debtId && r.due_date === item.date)), row])
      }
      return
    }
    if (item.scheduleId) {
      fail((await supabase.from('debt_schedule').update({ skipped: true }).eq('id', item.scheduleId)).error)
    } else {
      fail(
        (
          await supabase.from('debt_schedule').upsert(
            { debt_id: item.debtId, due_date: item.date, amount: item.amount, kind: item.kind, recurring: true, skipped: true, entry_id: null },
            { onConflict: 'debt_id,due_date,recurring' },
          )
        ).error,
      )
    }
  },

  /** Pay a pending payment: creates the real entry and settles the item together. */
  async payDue(p: { item: DueItem; amount: number; entry_date: string; note: string }): Promise<void> {
    const { item } = p
    if (!supabase) {
      const entryId = crypto.randomUUID()
      const now = new Date().toISOString()
      write(KEY_DEBT_ENTRIES, [
        { id: entryId, debt_id: item.debtId, kind: item.kind, amount: p.amount, note: p.note, entry_date: p.entry_date, created_at: now },
        ...read<DebtEntry>(KEY_DEBT_ENTRIES, () => []),
      ])
      const list = read<DebtScheduleRow>(KEY_DEBT_SCHEDULE, () => [])
      if (item.scheduleId) {
        write(KEY_DEBT_SCHEDULE, list.map((r) => (r.id === item.scheduleId ? { ...r, entry_id: entryId } : r)))
      } else {
        const row: DebtScheduleRow = {
          id: crypto.randomUUID(),
          debt_id: item.debtId,
          due_date: item.date,
          amount: item.amount,
          kind: item.kind,
          note: '',
          recurring: true,
          skipped: false,
          entry_id: entryId,
          created_at: now,
        }
        write(KEY_DEBT_SCHEDULE, [...list.filter((r) => !(r.recurring && r.debt_id === item.debtId && r.due_date === item.date)), row])
      }
      return
    }
    fail(
      (
        await supabase.rpc('pay_debt_due', {
          p_debt: item.debtId,
          p_due_date: item.date,
          p_schedule: item.scheduleId ?? null,
          p_kind: item.kind,
          p_amount: p.amount,
          p_entry_date: p.entry_date,
          p_note: p.note,
          p_planned: item.amount,
        })
      ).error,
    )
  },

  async listDebtEntries(): Promise<DebtEntry[]> {
    if (!supabase) return read<DebtEntry>(KEY_DEBT_ENTRIES, () => [])
    const { data, error } = await supabase
      .from('debt_entries')
      .select('*')
      .order('entry_date', { ascending: false })
    fail(error)
    return (data as DebtEntry[]).map((e) => ({ ...e, amount: Number(e.amount) }))
  },

  async addDebtEntry(input: DebtEntryInput): Promise<void> {
    if (!supabase) {
      const row = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() }
      write(KEY_DEBT_ENTRIES, [row, ...read<DebtEntry>(KEY_DEBT_ENTRIES, () => [])])
      return
    }
    fail((await supabase.from('debt_entries').insert(input)).error)
  },

  async deleteDebtEntry(id: string): Promise<void> {
    if (!supabase) {
      write(KEY_DEBT_ENTRIES, read<DebtEntry>(KEY_DEBT_ENTRIES, () => []).filter((e) => e.id !== id))
      write(
        KEY_DEBT_SCHEDULE,
        read<DebtScheduleRow>(KEY_DEBT_SCHEDULE, () => []).map((r) => (r.entry_id === id ? { ...r, entry_id: null } : r)),
      )
      return
    }
    fail((await supabase.from('debt_entries').delete().eq('id', id)).error)
  },

  /** Managers get every payment; a specialist's query returns only their own (RLS). */
  async listPayments(): Promise<SalaryPayment[]> {
    if (!supabase) return read<SalaryPayment>(KEY_PAYMENTS, noPayments)
    const { data, error } = await supabase
      .from('salary_payments')
      .select('*')
      .order('created_at', { ascending: false })
    fail(error)
    return (data as SalaryPayment[]).map((p) => ({ ...p, amount: Number(p.amount) }))
  },

  async addPayment(input: PaymentInput): Promise<void> {
    if (!supabase) {
      const row = { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() }
      write(KEY_PAYMENTS, [row, ...read<SalaryPayment>(KEY_PAYMENTS, noPayments)])
      return
    }
    fail((await supabase.from('salary_payments').insert(input)).error)
  },

  async deletePayment(id: string): Promise<void> {
    if (!supabase) {
      write(
        KEY_PAYMENTS,
        read<SalaryPayment>(KEY_PAYMENTS, noPayments).filter((p) => p.id !== id),
      )
      return
    }
    fail((await supabase.from('salary_payments').delete().eq('id', id)).error)
  },

  async listEmployees(): Promise<Employee[]> {
    if (!supabase) {
      return read<Employee>(KEY_EMPLOYEES, seedEmployees).map((e) => ({
        ...e,
        active: e.active !== false,
        salary_type: e.salary_type ?? 'fixed',
        salary_value: Number(e.salary_value ?? 0),
      }))
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('full_name')
    fail(error)
    // Salaries live in a manager-only table: for everyone else this returns no rows.
    const sal = await supabase.from('salary_agreements').select('*')
    fail(sal.error)
    const byId = new Map(
      (sal.data as { employee_id: string; type: SalaryType; value: number }[]).map((s) => [
        s.employee_id,
        s,
      ]),
    )
    return (data as Omit<Employee, 'salary_type' | 'salary_value'>[]).map((p) => ({
      ...p,
      salary_type: byId.get(p.id)?.type ?? 'fixed',
      salary_value: Number(byId.get(p.id)?.value ?? 0),
    }))
  },

  /**
   * Specialist analytics. A real specialist goes through the database function, which
   * returns only order counts for the rest of the team. Demo mode and the developer's
   * preview (who can read everything anyway) are computed locally.
   */
  async specialistReport(
    start: Date,
    end: Date,
    userId: string,
    local: boolean,
  ): Promise<SpecialistReport> {
    if (!supabase || local) {
      const [orders, employees] = await Promise.all([this.listOrders(), this.listEmployees()])
      return buildSpecialistReport(orders, employees, userId, start, end)
    }
    const { data, error } = await supabase.rpc('specialist_report', {
      p_from: start.toISOString(),
      p_to: end.toISOString(),
    })
    fail(error)
    const r = data as SpecialistReport
    const money = (rows: SpecialistReport['earned']) =>
      rows.map((x) => ({ currency: x.currency, amount: Number(x.amount) }))
    return {
      team: r.team.map((m) => ({ ...m, total: Number(m.total), done: Number(m.done) })),
      earned: money(r.earned),
      pending: money(r.pending),
      active: Number(r.active),
      overdue: Number(r.overdue),
      agreement: r.agreement
        ? { type: r.agreement.type, value: Number(r.agreement.value) }
        : null,
    }
  },

  async saveEmployee(
    input: {
      full_name: string
      email: string
      role: Role
      active: boolean
      salary_type: SalaryType
      salary_value: number
    },
    id?: string,
  ): Promise<void> {
    if (!supabase) {
      const list = read<Employee>(KEY_EMPLOYEES, seedEmployees)
      if (id) {
        write(KEY_EMPLOYEES, list.map((e) => (e.id === id ? { ...e, ...input } : e)))
      } else {
        write(KEY_EMPLOYEES, [...list, { ...input, id: crypto.randomUUID() }])
      }
      return
    }
    if (!id) throw new Error('Create the user in Supabase Authentication first.')
    fail(
      (
        await supabase
          .from('profiles')
          .update({ full_name: input.full_name, role: input.role, active: input.active })
          .eq('id', id)
      ).error,
    )
    fail(
      (
        await supabase.from('salary_agreements').upsert({
          employee_id: id,
          type: input.salary_type,
          value: input.salary_value,
        })
      ).error,
    )
  },
}
