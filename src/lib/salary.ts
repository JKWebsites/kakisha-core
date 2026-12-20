import type { Currency, Order, SalaryPayment } from '@/types'
import { CURRENCIES, isDead } from '@/types'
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

/** Salary still unpaid per order of one worker, whatever the period; done = the order is finished. */
export const salaryLeft = (orders: Order[], payments: SalaryPayment[], employeeId: string) =>
  orders
    .filter((o) => o.assigned_to === employeeId && !isDead(o.status))
    .map((o) => {
      const paid = payments
        .filter((p) => p.order_id === o.id && p.employee_id === employeeId)
        .reduce((s, p) => s + p.amount, 0)
      return {
        currency: o.currency,
        amount: Math.max(0, orderCosts(o).salary - paid),
        done: o.status === 'shipped',
      }
    })
    .filter((x) => x.amount > 0)

/** Still owed for finished orders only. Unfinished orders are not due yet. */
export const salaryOwed = (orders: Order[], payments: SalaryPayment[], employeeId: string) =>
  perCurrency(salaryLeft(orders, payments, employeeId).filter((x) => x.done))

export const sumAmounts = perCurrency
