import type { CapitalEntry, Currency, Debt, DebtEntry, Employee, Order, OrderEntry, SalaryPayment } from '@/types'
import { CURRENCIES, isDead } from '@/types'
import type { DueReserve } from './due'
import { deadMoneyLeft, expectedExpensesLeft } from './expected'
import { salaryLeft } from './salary'

/** One line of the combined money log. amount is signed: + in, - out. */
export interface LedgerRow {
  key: string
  date: string
  source: 'order' | 'salary' | 'capital' | 'debt'
  kind: string
  amount: number
  currency: Currency
  note: string
  /** order id or worker name shown next to the line */
  ref: string
  /** set only for capital entries, which can be deleted here */
  capitalId?: string
  /** set only for debt entries, which can be deleted here */
  debtEntryId?: string
  /** paid with a debt, or an opening balance: shown in the log but cash is not touched */
  noCash?: boolean
  /** the debt this row belongs to, and its name */
  debtId?: string
  debtName?: string
}

/** What a row does to the money in hand. */
export const cashOf = (r: LedgerRow) => (r.noCash ? 0 : r.amount)

const DEBT_SIGN: Record<DebtEntry['kind'], 1 | -1> = { draw: 1, repayment: -1, fee: -1, opening: 1 }

const ENTRY_SIGN: Record<OrderEntry['kind'], 1 | -1> = { income: 1, buyout: 1, refund: -1, material: -1 }
const CAPITAL_SIGN: Record<CapitalEntry['kind'], 1 | -1> = { deposit: 1, withdrawal: -1, expense: -1 }

export function buildLedger(
  entries: OrderEntry[],
  payments: SalaryPayment[],
  capital: CapitalEntry[],
  employees: Employee[],
  debtEntries: DebtEntry[] = [],
  debts: Debt[] = [],
): LedgerRow[] {
  const name = (id: string) => employees.find((e) => e.id === id)?.full_name ?? ''
  const debtName = (id?: string | null) => (id ? debts.find((d) => d.id === id)?.name : undefined)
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
      noCash: !!e.debt_id,
      debtId: e.debt_id ?? undefined,
      debtName: debtName(e.debt_id),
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
      noCash: !!p.debt_id,
      debtId: p.debt_id ?? undefined,
      debtName: debtName(p.debt_id),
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
      noCash: !!c.debt_id,
      debtId: c.debt_id ?? undefined,
      debtName: debtName(c.debt_id),
    })),
    ...debtEntries.map((d) => ({
      key: `d-${d.id}`,
      date: d.entry_date,
      source: 'debt' as const,
      kind: d.kind,
      amount: DEBT_SIGN[d.kind] * d.amount,
      currency: debts.find((x) => x.id === d.debt_id)?.currency ?? ('GEL' as Currency),
      note: d.note,
      ref: debtName(d.debt_id) ?? '',
      debtEntryId: d.id,
      noCash: d.kind === 'opening',
      debtId: d.debt_id,
      debtName: debtName(d.debt_id),
    })),
  ]
  return rows.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1))
}

/** Capital figures per currency; `from`/`to` (ISO dates) limit only the period part. */
export function capitalSummary(
  ledger: LedgerRow[],
  orders: Order[],
  entries: OrderEntry[],
  payments: SalaryPayment[],
  employees: Employee[],
  from: string,
  to: string,
  owedByCurrency: { currency: string; amount: number }[] = [],
  /** first expected payment of each debt; only this is kept back from the safe sum, not the whole debt */
  reserve: DueReserve[] = [],
) {
  const owedLeft = employees.flatMap((e) => salaryLeft(orders, payments, e.id))
  const expected = expectedExpensesLeft(orders, entries)
  const refunds = deadMoneyLeft(orders, entries)
  const pick = (list: { currency: string; amount: number }[], c: Currency) =>
    list.find((x) => x.currency === c)?.amount ?? 0

  return CURRENCIES.map((currency) => {
    const mine = ledger.filter((r) => r.currency === currency)
    // money in hand and the period cards count cash only; rows paid with a debt do not move it
    const cash = mine.filter((r) => !r.noCash)
    const inPeriod = cash.filter((r) => r.date >= from && r.date <= to)
    const total = cash.reduce((s, r) => s + r.amount, 0)
    const owed = owedByCurrency.filter((x) => x.currency === currency).reduce((s, x) => s + x.amount, 0)
    const advances = orders
      .filter((o) => o.currency === currency && o.status !== 'shipped' && !isDead(o.status))
      .reduce((s, o) => s + o.paid, 0)
    // salary still unpaid on finished orders and the part that will fall due on unfinished ones
    const salaryDue = owedLeft.filter((x) => x.currency === currency).reduce((s, x) => s + x.amount, 0)
    const refundLeft = refunds.find((x) => x.currency === currency)?.refundLeft ?? 0
    const materialsLeft = pick(expected, currency)
    const due = reserve.find((x) => x.currency === currency)
    // every known transaction of the period: what came in and what went out
    const income = inPeriod.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0)
    const outcome = inPeriod.filter((r) => r.amount < 0).reduce((s, r) => s - r.amount, 0)
    return {
      currency,
      total,
      advances,
      owed,
      safe: total - salaryDue - refundLeft - materialsLeft - (due?.amount ?? 0),
      dueUnknown: due?.unknown ?? 0,
      income,
      outcome,
      used: mine.length > 0 || owed !== 0,
    }
  }).filter((x) => x.used)
}
