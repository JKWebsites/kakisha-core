import type { Debt, DebtScheduleRow, DueKind } from '@/types'
import type { DebtBalance } from './debts'

/** One payment that is still to be made: a planned one-off or a date of a debt's repeating rule. */
export interface DueItem {
  key: string
  debtId: string
  /** ISO date */
  date: string
  /** null = amount not known */
  amount: number | null
  kind: DueKind
  note: string
  recurring: boolean
  /** the planned row (one-off) it belongs to */
  scheduleId?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`

/** Same day of month n months later; the last day when the month is shorter. */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(y, m - 1 + n, 1)
  return iso(t.getFullYear(), t.getMonth(), Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()))
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(y, m - 1, d + n)
  return iso(t.getFullYear(), t.getMonth(), t.getDate())
}

const settled = (r: DebtScheduleRow) => r.skipped || r.entry_id !== null

/**
 * Pending payments of active debts, oldest first: all open planned ones, and for each repeating
 * rule the unsettled dates of the last ~3 months plus the next 3. Dates before today are overdue.
 */
export function upcomingDue(debts: Debt[], schedule: DebtScheduleRow[], today: string): DueItem[] {
  const items: DueItem[] = []
  for (const debt of debts.filter((d) => d.active)) {
    for (const r of schedule.filter((x) => x.debt_id === debt.id && !x.recurring && !settled(x))) {
      items.push({
        key: `p-${r.id}`,
        debtId: debt.id,
        date: r.due_date,
        amount: r.amount,
        kind: r.kind,
        note: r.note,
        recurring: false,
        scheduleId: r.id,
      })
    }
    if (!debt.due_day) continue
    const from = debt.due_from ?? today
    const lookback = addDays(today, -92)
    const start = from > lookback ? from : lookback
    const [sy, sm] = start.split('-').map(Number)
    let future = 0
    for (let i = 0; i < 60 && future < 3; i++) {
      const t = new Date(sy, sm - 1 + i, 1)
      const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()
      const date = iso(t.getFullYear(), t.getMonth(), Math.min(debt.due_day, last))
      if (date < start) continue
      const mark = schedule.find((x) => x.recurring && x.debt_id === debt.id && x.due_date === date)
      if (mark && settled(mark)) continue
      items.push({
        key: `r-${debt.id}-${date}`,
        debtId: debt.id,
        date,
        amount: debt.due_amount,
        kind: debt.due_kind,
        note: debt.due_note,
        recurring: true,
      })
      if (date >= today) future++
    }
  }
  return items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/** The closest pending payment of each debt (items come sorted by date). */
export const firstDuePerDebt = (items: DueItem[]): DueItem[] =>
  items.filter((it, i) => items.findIndex((x) => x.debtId === it.debtId) === i)

export interface DueReserve {
  currency: string
  /** known first payments */
  amount: number
  /** debts whose first payment is not known: no plan, or a plan without an amount */
  unknown: number
}

/**
 * What "safe to withdraw" keeps back for debts: the first pending payment of each one.
 * A repayment is not expected while nothing is owed (a limit that is not drawn); a fee is.
 */
export function dueReserve(balances: DebtBalance[], items: DueItem[]): DueReserve[] {
  const first = firstDuePerDebt(items)
  const out = new Map<string, DueReserve>()
  for (const { debt, owed } of balances) {
    const item = first.find((x) => x.debtId === debt.id)
    if (owed <= 0.005 && item?.kind !== 'fee') continue
    const row = out.get(debt.currency) ?? { currency: debt.currency, amount: 0, unknown: 0 }
    if (item && item.amount !== null) row.amount += item.amount
    else row.unknown++
    out.set(debt.currency, row)
  }
  return [...out.values()]
}
