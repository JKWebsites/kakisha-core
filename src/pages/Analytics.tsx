import { useMemo } from 'react'
import { CustomRange, PeriodSelect } from '@/components/PeriodPicker'
import { Card } from '@/components/ui'
import { useEmployees, useOrders } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { usePeriod } from '@/lib/usePeriod'
import { formatMoney, orderCosts } from '@/lib/utils'
import { CURRENCIES, STATUSES } from '@/types'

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
            <span className="min-w-0 break-words text-slate-700">{r.label}</span>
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
  const state = usePeriod()

  // Orders taken (created) within the selected period.
  const orders = useMemo(() => {
    const start = state.range.start.getTime()
    const end = state.range.end.getTime()
    return allOrders.filter((o) => {
      const ts = new Date(o.created_at).getTime()
      return ts >= start && ts <= end
    })
  }, [allOrders, state.range])

  // Per currency: turnover = sum of prices, profit = turnover minus all order expenses
  // (consumables + percent-based salary of the assignee).
  const totals = CURRENCIES.map((c) => {
    const rows = orders.filter((o) => o.currency === c)
    const turnover = rows.reduce((s, o) => s + o.price, 0)
    const expenses = rows.reduce((s, o) => s + orderCosts(o).total, 0)
    // Turnover splits into what is already in hand and what is still to collect.
    const received = rows.reduce((s, o) => s + o.paid, 0)
    const outstanding = rows.reduce((s, o) => s + Math.max(0, o.price - o.paid), 0)
    return { currency: c, turnover, received, outstanding, profit: turnover - expenses, used: rows.length > 0 }
  }).filter((x) => x.used)

  const statusRows = STATUSES.map((s) => ({
    key: s,
    label: t.status[s],
    value: orders.filter((o) => o.status === s).length,
    color: STATUS_BAR[s],
  }))

  const workers = employees.filter((e) => e.role !== 'developer')
  const byValue = (a: { value: number }, b: { value: number }) => b.value - a.value

  // Current load: everything not shipped yet, whatever the selected period is.
  const currentLoadRows = workers
    .map((e) => ({
      key: e.id,
      label: e.full_name,
      value: allOrders.filter((o) => o.assigned_to === e.id && o.status !== 'shipped').length,
      color: 'bg-indigo-500',
    }))
    .sort(byValue)

  // Load for the period: all orders taken in it, finished or not.
  const periodLoadRows = workers
    .map((e) => ({
      key: e.id,
      label: e.full_name,
      value: orders.filter((o) => o.assigned_to === e.id).length,
      color: 'bg-teal-500',
    }))
    .sort(byValue)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.nav.analytics}</h1>
        <PeriodSelect state={state} />
      </div>

      <CustomRange state={state} />

      <div className="grid grid-cols-2 gap-3">
        <Card className="col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.analytics.turnover}</div>
          {totals.length === 0 ? (
            <div className="text-2xl font-bold">—</div>
          ) : (
            <div className="space-y-0.5">
              {totals.map((x) => (
                <div key={x.currency} className="text-xl font-bold break-words sm:text-2xl">
                  {formatMoney(x.turnover, x.currency)}
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.analytics.profit}</div>
          {totals.length === 0 ? (
            <div className="text-2xl font-bold">—</div>
          ) : (
            <div className="space-y-0.5">
              {totals.map((x) => (
                <div
                  key={x.currency}
                  className={`text-xl font-bold sm:text-2xl ${x.profit < 0 ? 'text-red-600' : 'text-emerald-600'}`}
                >
                  {formatMoney(x.profit, x.currency)}
                </div>
              ))}
            </div>
          )}
        </Card>
        {(
          [
            { key: 'received', label: t.analytics.received, tone: 'text-emerald-600' },
            { key: 'outstanding', label: t.analytics.outstanding, tone: 'text-amber-600' },
          ] as const
        ).map(({ key, label, tone }) => (
          <Card key={key} className="col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{label}</div>
            {totals.length === 0 ? (
              <div className="text-2xl font-bold">—</div>
            ) : (
              <div className="space-y-0.5">
                {totals.map((x) => (
                  <div key={x.currency} className={`text-xl font-bold break-words sm:text-2xl ${tone}`}>
                    {formatMoney(x[key], x.currency)}
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}
        <Card className="col-span-2">
          <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.analytics.orders}</div>
          <div className="text-2xl font-bold">{orders.length}</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <h2 className="mb-3 text-sm font-semibold">{t.analytics.byStatus}</h2>
          <BarList rows={statusRows} />
        </Card>
        <Card>
          <h2 className="text-sm font-semibold">{t.analytics.currentLoad}</h2>
          <p className="mb-3 text-xs text-slate-500">{t.analytics.currentLoadHint}</p>
          <BarList rows={currentLoadRows} />
        </Card>
        <Card className="md:col-span-2 xl:col-span-1">
          <h2 className="text-sm font-semibold">{t.analytics.periodLoad}</h2>
          <p className="mb-3 text-xs text-slate-500">{t.analytics.periodLoadHint}</p>
          <BarList rows={periodLoadRows} />
        </Card>
      </div>
    </div>
  )
}
