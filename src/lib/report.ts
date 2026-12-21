import type { Currency, Employee, Order, SpecialistReport } from '@/types'
import { CURRENCIES, isDead } from '@/types'
import { daysUntil, orderCosts } from './utils'

const byCurrency = (rows: Order[]): { currency: Currency; amount: number }[] =>
  CURRENCIES.map((currency) => ({
    currency,
    amount: rows
      .filter((o) => o.currency === currency)
      .reduce((s, o) => s + orderCosts(o).salary, 0),
  })).filter((x) => x.amount > 0)

/**
 * Same numbers as the database function `specialist_report`, computed in the browser.
 * Used in demo mode and for the developer's "view as specialist" preview, where the
 * caller can already read every order.
 */
export function buildSpecialistReport(
  orders: Order[],
  employees: Employee[],
  userId: string,
  start: Date,
  end: Date,
): SpecialistReport {
  const inRange = (o: Order) => {
    const ts = new Date(o.created_at).getTime()
    return ts >= start.getTime() && ts <= end.getTime()
  }
  const mine = orders.filter((o) => o.assigned_to === userId)
  const open = mine.filter((o) => o.status !== 'shipped' && !isDead(o.status))
  const me = employees.find((e) => e.id === userId)

  const team = employees
    .filter((e) => e.role === 'specialist')
    .map((e) => {
      const rows = orders.filter((o) => o.assigned_to === e.id && inRange(o) && !isDead(o.status))
      return {
        id: e.id,
        name: e.full_name,
        total: rows.length,
        done: rows.filter((o) => o.status === 'shipped').length,
      }
    })
    .sort((a, b) => b.done - a.done || b.total - a.total || a.name.localeCompare(b.name))

  return {
    team,
    earned: byCurrency(mine.filter((o) => o.status === 'shipped' && inRange(o))),
    pending: byCurrency(open),
    active: open.length,
    overdue: open.filter((o) => (daysUntil(o.deadline) ?? 0) < 0).length,
    agreement: me ? { type: me.salary_type, value: me.salary_value } : null,
  }
}
