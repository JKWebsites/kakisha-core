import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { Currency, Employee, Order, Status } from '@/types'
import { t } from './strings'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

export const formatMoney = (value: number, currency: Currency, digits = 2) =>
  new Intl.NumberFormat('ka-GE', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits === 0 ? 0 : undefined,
    maximumFractionDigits: digits,
  }).format(value)

/** Percent an assignee earns per order: only percent agreements count (fixed pay is monthly). */
export const percentFor = (e?: Pick<Employee, 'salary_type' | 'salary_value'> | null) =>
  e?.salary_type === 'percent' ? e.salary_value : 0

/**
 * Cost breakdown of one order. Salary = price x the percent locked in on the order,
 * so later changes to an employee's agreement don't rewrite past orders.
 */
export const orderCosts = (
  order: Pick<Order, 'price' | 'expenses' | 'salary_percent' | 'salary_final'>,
) => {
  const salary = order.salary_final ?? (order.price * order.salary_percent) / 100
  const total = order.expenses + salary
  return {
    consumables: order.expenses,
    salary,
    percent: order.salary_percent,
    total,
    profit: order.price - total,
  }
}

/** Calendar time between work start and finish; null when the start was never recorded. */
export function timeConsumed(start: string | null, end: string | null) {
  if (!start || !end) return null
  const minutes = Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 60_000))
  const d = Math.floor(minutes / 1440)
  const h = Math.floor((minutes % 1440) / 60)
  const m = minutes % 60
  if (d) return t.duration.days(d, h)
  if (h) return t.duration.hours(h, m)
  return t.duration.minutes(m)
}

/** Local calendar date of a timestamp, e.g. the day an order was finished. */
export const formatTimestamp = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('ka-GE', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))
    : ''

export const formatDate = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('ka-GE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(iso + 'T00:00:00'))
    : '—'

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

/** Whole days until deadline (negative = late). null when no deadline. */
export const daysUntil = (iso: string | null): number | null => {
  if (!iso) return null
  const diff = new Date(iso + 'T00:00:00').getTime() - startOfToday().getTime()
  return Math.round(diff / 86_400_000)
}

export type Period = 'today' | 'week' | 'month' | 'year' | 'five_years'

/** Start of the selected reporting period (local time). Weeks start on Monday. */
export const periodStart = (p: Period): Date => {
  const d = startOfToday()
  switch (p) {
    case 'week':
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
      return d
    case 'month':
      d.setDate(1)
      return d
    case 'year':
      return new Date(d.getFullYear(), 0, 1)
    case 'five_years':
      return new Date(d.getFullYear() - 5, d.getMonth(), d.getDate())
    default:
      return d
  }
}

export const toIsoDate = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const addDays = (n: number) => {
  const d = startOfToday()
  d.setDate(d.getDate() + n)
  return toIsoDate(d)
}

export const statusStyle: Record<Status, string> = {
  backlog: 'bg-slate-100 text-slate-700 ring-slate-200',
  todo: 'bg-sky-50 text-sky-700 ring-sky-200',
  in_progress: 'bg-amber-50 text-amber-800 ring-amber-200',
  review: 'bg-violet-50 text-violet-700 ring-violet-200',
  shipped: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
  problem: 'bg-orange-50 text-orange-800 ring-orange-200',
}

export const deadlineInfo = (iso: string | null, status: Status) => {
  const n = daysUntil(iso)
  if (n === null) return { label: t.msg.noDeadline, tone: 'text-slate-500' }
  if (status === 'shipped' || status === 'cancelled' || status === 'problem')
    return { label: formatDate(iso), tone: 'text-slate-500' }
  if (n < 0) return { label: t.msg.daysLate(-n), tone: 'text-red-600 font-semibold' }
  if (n === 0) return { label: t.msg.dueToday, tone: 'text-red-600 font-semibold' }
  if (n <= 3) return { label: t.msg.daysLeft(n), tone: 'text-amber-600 font-semibold' }
  return { label: t.msg.daysLeft(n), tone: 'text-slate-600' }
}
