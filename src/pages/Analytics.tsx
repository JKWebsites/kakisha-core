import { useMemo, useState } from 'react'
import { Card, Select } from '@/components/ui'
import { useEmployees, useOrders } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { formatMoney, periodStart, type Period } from '@/lib/utils'
import { CURRENCIES, STATUSES } from '@/types'

const PERIODS: Period[] = ['today', 'week', 'month', 'year', 'five_years']

const STATUS_BAR: Record<string, string> = {
  backlog: 'bg-slate-400',
  todo: 'bg-sky-500',
  in_progress: 'bg-amber-500',
  review: 'bg-violet-500',
  shipped: 'bg-emerald-500',
}

/** Readable on any width: label + count on top, proportional bar below. */
function BarList({
  rows,
}: {
  rows: { key: string; label: string; value: number; color: string }[]
}) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-slate-700">{r.label}</span>
            <span className="font-semibold tabular-nums">{r.value}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${r.color}`}
              style={{ width: `${(r.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function Analytics() {
  const { data: allOrders = [] } = useOrders()
  const { data: employees = [] } = useEmployees()
  const [period, setPeriod] = useState<Period>('month')

  // Orders taken (created) within the selected period.
  const orders = useMemo(() => {
    const from = periodStart(period).getTime()
    return allOrders.filter((o) => new Date(o.created_at).getTime() >= from)
  }, [allOrders, period])

  const totals = CURRENCIES.map((c) => ({
    currency: c,
    value: orders.filter((o) => o.currency === c).reduce((s, o) => s + o.price, 0),
  })).filter((x) => x.value > 0)

  const statusRows = STATUSES.map((s) => ({
    key: s,
    label: t.status[s],
    value: orders.filter((o) => o.status === s).length,
    color: STATUS_BAR[s],
  }))

  const employeeRows = employees
    .filter((e) => e.role !== 'developer')
    .map((e) => ({
      key: e.id,
      label: e.full_name,
      value: orders.filter((o) => o.assigned_to === e.id && o.status !== 'shipped').length,
      color: 'bg-indigo-500',
    }))
    .sort((a, b) => b.value - a.value)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t.nav.analytics}</h1>
        <Select
          className="w-44"
          aria-label={t.analytics.period}
          value={period}
          onChange={(e) => setPeriod(e.target.value as Period)}
        >
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              {t.period[p]}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">{t.analytics.total}</div>
          {totals.length === 0 ? (
            <div className="text-2xl font-bold">—</div>
          ) : (
            <div className="space-y-0.5">
              {totals.map((x) => (
                <div key={x.currency} className="text-xl font-bold sm:text-2xl">
                  {formatMoney(x.value, x.currency)}
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">{t.analytics.orders}</div>
          <div className="text-2xl font-bold">{orders.length}</div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-sm font-semibold">{t.analytics.byStatus}</h2>
          <BarList rows={statusRows} />
        </Card>
        <Card>
          <h2 className="mb-3 text-sm font-semibold">{t.analytics.byEmployee}</h2>
          <BarList rows={employeeRows} />
        </Card>
      </div>
    </div>
  )
}
