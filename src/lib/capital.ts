import type { CapitalEntry, Currency, Employee, Order, OrderEntry, SalaryPayment } from '@/types'
import { CURRENCIES, isDead } from '@/types'
import { deadMoneyLeft, expectedExpensesLeft } from './expected'
import { salaryLeft } from './salary'

/** One line of the combined money log. amount is signed: + in, - out. */
export interface LedgerRow {
  key: string
  date: string
  source: 'order' | 'salary' | 'capital'
  kind: string
  amount: number
  currency: Currency
  note: string
  /** order id or worker name shown next to the line */
  ref: string
  /** set only for capital entries, which can be deleted here */
  capitalId?: string
}

const ENTRY_SIGN: Record<OrderEntry['kind'], 1 | -1> = { income: 1, buyout: 1, refund: -1, material: -1 }
const CAPITAL_SIGN: Record<CapitalEntry['kind'], 1 | -1> = { deposit: 1, withdrawal: -1, expense: -1 }

export function buildLedger(
  entries: OrderEntry[],
  payments: SalaryPayment[],
  capital: CapitalEntry[],
  employees: Employee[],
): LedgerRow[] {
  const name = (id: string) => employees.find((e) => e.id === id)?.full_name ?? ''
  const rows: LedgerRow[] = [
    ...entries.map((e) => ({
      key: `o-${e.id}`,
      date: e.paid_on,
      source: 'order' as const,
      kind: e.kind,
      amount: ENTRY_SIGN[e.kind] * e.amount,
      currency: e.currency,
      note: e.note,
      ref: e.order_id,
    })),
    ...payments.map((p) => ({
      key: `s-${p.id}`,
      date: p.paid_on,
      source: 'salary' as const,
      kind: 'salary',
      amount: -p.amount,
      currency: p.currency,
      note: p.note,
      ref: name(p.employee_id),
    })),
    ...capital.map((c) => ({
      key: `c-${c.id}`,
      date: c.entry_date,
      source: 'capital' as const,
      kind: c.kind,
      amount: CAPITAL_SIGN[c.kind] * c.amount,
      currency: c.currency,
      note: c.note,
      ref: c.category,
      capitalId: c.id,
    })),
  ]
  return rows.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1))
}

const sum = (rows: LedgerRow[], pick: (r: LedgerRow) => boolean) =>
  rows.filter(pick).reduce((s, r) => s + Math.abs(r.amount), 0)

/** Capital figures per currency; `from`/`to` (ISO dates) limit only the period part. */
export function capitalSummary(
  ledger: LedgerRow[],
  orders: Order[],
  entries: OrderEntry[],
  payments: SalaryPayment[],
  employees: Employee[],
  from: string,
  to: string,
) {
  const owedLeft = employees.flatMap((e) => salaryLeft(orders, payments, e.id))
  const expected = expectedExpensesLeft(orders, entries)
  const refunds = deadMoneyLeft(orders, entries)
  const pick = (list: { currency: string; amount: number }[], c: Currency) =>
    list.find((x) => x.currency === c)?.amount ?? 0

  return CURRENCIES.map((currency) => {
    const mine = ledger.filter((r) => r.currency === currency)
    const inPeriod = mine.filter((r) => r.date >= from && r.date <= to)
    const total = mine.reduce((s, r) => s + r.amount, 0)
    const advances = orders
      .filter((o) => o.currency === currency && o.status !== 'shipped' && !isDead(o.status))
      .reduce((s, o) => s + o.paid, 0)
    // salary still unpaid on finished orders and the part that will fall due on unfinished ones
    const salaryDue = owedLeft.filter((x) => x.currency === currency).reduce((s, x) => s + x.amount, 0)
    const refundLeft = refunds.find((x) => x.currency === currency)?.refundLeft ?? 0
    const materialsLeft = pick(expected, currency)
    const withdrawn = sum(inPeriod, (r) => r.source === 'capital' && r.kind === 'withdrawal')
    // profit of the period: money in from clients minus materials, salary and general costs
    const profit = inPeriod
      .filter((r) => !(r.source === 'capital' && (r.kind === 'withdrawal' || r.kind === 'deposit')))
      .reduce((s, r) => s + r.amount, 0)
    return {
      currency,
      total,
      advances,
      safe: total - salaryDue - refundLeft - materialsLeft,
      withdrawn,
      profit,
      used: mine.length > 0,
    }
  }).filter((x) => x.used)
}
