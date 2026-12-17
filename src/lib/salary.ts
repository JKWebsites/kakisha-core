import type { Currency, Order, SalaryPayment } from '@/types'
import { CURRENCIES } from '@/types'
import { orderCosts, toIsoDate } from './utils'

export interface Amount {
  currency: Currency
  amount: number
}

const perCurrency = (items: Amount[]): Amount[] =>
  CURRENCIES.map((currency) => ({
    currency,
    amount: items.filter((i) => i.currency === currency).reduce((s, i) => s + i.amount, 0),
    used: items.some((i) => i.currency === currency),
  }))
    .filter((x) => x.used)
    .map(({ currency, amount }) => ({ currency, amount }))

/** Salary handed out between two dates (by payment date). */
export const salaryPaid = (payments: SalaryPayment[], start: Date, end: Date) => {
  const from = toIsoDate(start)
  const to = toIsoDate(end)
  return perCurrency(payments.filter((p) => p.paid_on >= from && p.paid_on <= to))
}

/** Still owed for finished orders, whatever the period. Unfinished orders are not due yet. */
export const salaryOwed = (orders: Order[], payments: SalaryPayment[], employeeId: string) =>
  perCurrency(
    orders
      .filter((o) => o.status === 'shipped' && o.assigned_to === employeeId)
      .map((o) => {
        const paid = payments
          .filter((p) => p.order_id === o.id && p.employee_id === employeeId)
          .reduce((s, p) => s + p.amount, 0)
        return { currency: o.currency, amount: Math.max(0, orderCosts(o).salary - paid) }
      })
      .filter((x) => x.amount > 0),
  )

export const sumAmounts = perCurrency
