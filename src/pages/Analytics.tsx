import { useMemo } from 'react'
import { CustomRange, PeriodSelect } from '@/components/PeriodPicker'
import { Card } from '@/components/ui'
import { useEmployees, useEntries, useOrders, usePayments } from '@/lib/hooks'
import { deadMoneyLeft, expectedExpensesLeft } from '@/lib/expected'
import { salaryLeft, salaryPaid, sumAmounts } from '@/lib/salary'
import { t } from '@/lib/strings'
import { usePeriod } from '@/lib/usePeriod'
import { formatMoney, toIsoDate } from '@/lib/utils'
import { CURRENCIES, STATUSES, isDead } from '@/types'

const STATUS_BAR: Record<string, string> = {
  backlog: 'bg-slate-400',
  todo: 'bg-sky-500',
  in_progress: 'bg-amber-500',
  review: 'bg-violet-500',
  shipped: 'bg-emerald-500',
  cancelled: 'bg-red-500',
  problem: 'bg-orange-500',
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
  const { data: payments = [] } = usePayments()
  const { data: entries = [] } = useEntries()

  // Orders taken within the selected period, by their intake date (editable for old orders).
  const orders = useMemo(() => {
    const start = state.range.start.getTime()
    const end = state.range.end.getTime()
    return allOrders.filter((o) => {
      const ts = new Date(o.started_at ?? o.created_at).getTime()
      return ts >= start && ts <= end
    })
  }, [allOrders, state.range])

  // Per currency, by the date money actually moved: received from clients, spent on materials
  // and salary. Outstanding is today's balance over all orders, whatever the period.
  const deadLeft = deadMoneyLeft(allOrders, entries)
  const from = toIsoDate(state.range.start)
  const to = toIsoDate(state.range.end)
  const moved = [...entries, ...payments.map((p) => ({ ...p, kind: 'salary' as const }))].filter(
    (x) => x.paid_on >= from && x.paid_on <= to,
  )
  const totals = CURRENCIES.map((c) => {
    const sum = (kind: 'income' | 'material' | 'salary' | 'refund' | 'buyout') =>
      moved.filter((x) => x.currency === c && x.kind === kind).reduce((s, x) => s + x.amount, 0)
    // money in: from the client and from buyouts, minus what was returned to clients
    const received = sum('income') + sum('buyout') - sum('refund')
    const materials = sum('material')
    const salary = sum('salary')
    // cancelled/problem orders are not expected income
    const outstanding = allOrders
      .filter((o) => o.currency === c && !isDead(o.status))
      .reduce((s, o) => s + Math.max(0, o.price - o.paid), 0)
    return {
      currency: c,
      received,
      materials,
      salary,
      spent: materials + salary,
      profit: received - materials - salary,
      outstanding,
      used: received !== 0 || materials !== 0 || salary !== 0 || outstanding !== 0,
    }
  }).filter((x) => x.used)

  // Unpaid salary of finished orders (due now) plus unfinished ones (still to come).
  const owedLeft = employees.flatMap((e) => salaryLeft(allOrders, payments, e.id))
  const owed = {
    rows: sumAmounts(owedLeft),
    due: sumAmounts(owedLeft.filter((x) => x.done)),
    upcoming: sumAmounts(owedLeft.filter((x) => !x.done)),
  }
  const amountOf = (rows: { currency: string; amount: number }[], c: string) =>
    rows.find((r) => r.currency === c)?.amount ?? 0
  // Still to come: materials not yet bought, and what that leaves of the receivable income.
  const expectedRows = expectedExpensesLeft(allOrders, entries)
  const forecast = CURRENCIES.map((c) => {
    const expenses = amountOf(expectedRows, c)
    const refund = deadLeft.find((x) => x.currency === c)?.refundLeft ?? 0
    const profit =
      (totals.find((x) => x.currency === c)?.outstanding ?? 0) - amountOf(owed.rows, c) - expenses - refund
    return { currency: c, expenses, refund, profit, used: expenses !== 0 || profit !== 0 || refund !== 0 }
  }).filter((x) => x.used)
  const givenRows = salaryPaid(payments, state.range.start, state.range.end)

  const statusRows = STATUSES.map((s) => ({
    key: s,
    label: t.status[s],
    value: orders.filter((o) => o.status === s).length,
    color: STATUS_BAR[s],
  }))

  const workers = employees.filter((e) => e.role !== 'developer')
  const byValue = (a: { value: number }, b: { value: number }) => b.value - a.value

  // Both load charts hide inactive workers unless they have something in that chart.
  // Current load: everything not finished or dead yet, whatever the selected period is.
  const currentLoadRows = workers
    .map((e) => ({
      key: e.id,
      label: e.full_name,
      value: allOrders.filter((o) => o.assigned_to === e.id && o.status !== 'shipped' && !isDead(o.status)).length,
      color: 'bg-indigo-500',
      active: e.active !== false,
    }))
    .filter((r) => r.active || r.value > 0)
    .sort(byValue)

  // Load for the period: all live orders taken in it, finished or not.
  const periodLoadRows = workers
    .map((e) => ({
      key: e.id,
      label: e.full_name,
      value: orders.filter((o) => o.assigned_to === e.id && !isDead(o.status)).length,
      color: 'bg-teal-500',
      active: e.active !== false,
    }))
    .filter((r) => r.active || r.value > 0)
    .sort(byValue)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.nav.analytics}</h1>
        <PeriodSelect state={state} />
      </div>

      <CustomRange state={state} />

      <div className="grid grid-cols-2 gap-3">
        {(
          [
            { key: 'received', label: t.analytics.received, tone: '', hint: t.analytics.receivedHint },
            { key: 'spent', label: t.analytics.spent, tone: '', hint: '' },
            { key: 'profit', label: t.analytics.profit, tone: 'text-emerald-600', hint: t.analytics.profitHint },
            { key: 'outstanding', label: t.analytics.outstanding, tone: 'text-amber-600', hint: t.analytics.outstandingHint },
          ] as const
        ).map(({ key, label, tone, hint }) => (
          <Card key={key} className="col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{label}</div>
            {totals.length === 0 ? (
              <div className="text-2xl font-bold">—</div>
            ) : (
              <div className="space-y-0.5">
                {totals.map((x) => (
                  <div
                    key={x.currency}
                    className={`text-xl font-bold break-words sm:text-2xl ${x[key] < 0 ? 'text-red-600' : tone}`}
                  >
                    {formatMoney(x[key], x.currency)}
                    {key === 'spent' && (
                      <div className="text-xs font-normal text-slate-500">
                        {t.analytics.spentParts(
                          formatMoney(x.materials, x.currency),
                          formatMoney(x.salary, x.currency),
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {key !== 'spent' && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
          </Card>
        ))}
        <Card className="col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.payroll.owed}</div>
          {owed.rows.length === 0 ? (
            <div className="text-2xl font-bold">—</div>
          ) : (
            owed.rows.map((x) => (
              <div key={x.currency} className="text-xl font-bold break-words sm:text-2xl">
                {formatMoney(x.amount, x.currency)}
                <div className="text-xs font-normal text-slate-500">
                  {t.payroll.owedParts(
                    formatMoney(amountOf(owed.due, x.currency), x.currency),
                    formatMoney(amountOf(owed.upcoming, x.currency), x.currency),
                  )}
                </div>
              </div>
            ))
          )}
        </Card>
        {(
          [
            { key: 'expenses', label: t.analytics.expectedExpenses, hint: t.analytics.expectedExpensesHint, tone: '' },
            { key: 'refund', label: t.analytics.refundLeft, hint: t.analytics.refundLeftHint, tone: '' },
            { key: 'profit', label: t.analytics.expectedProfit, hint: t.analytics.expectedProfitHint, tone: 'text-emerald-600' },
          ] as const
        ).map(({ key, label, hint, tone }) => (
          <Card key={key} className="col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{label}</div>
            {forecast.length === 0 ? (
              <div className="text-2xl font-bold">—</div>
            ) : (
              forecast.map((x) => (
                <div
                  key={x.currency}
                  className={`text-xl font-bold break-words sm:text-2xl ${x[key] < 0 ? 'text-red-600' : tone}`}
                >
                  {formatMoney(x[key], x.currency)}
                </div>
              ))
            )}
            <div className="mt-1 text-xs text-slate-400">{hint}</div>
          </Card>
        ))}
        <Card className="col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.analytics.orders}</div>
          <div className="text-2xl font-bold">{orders.length}</div>
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.payroll.given}</div>
          {givenRows.length === 0 ? (
            <div className="text-2xl font-bold">—</div>
          ) : (
            givenRows.map((x) => (
              <div key={x.currency} className="text-xl font-bold break-words sm:text-2xl">
                {formatMoney(x.amount, x.currency)}
              </div>
            ))
          )}
          <div className="mt-1 text-xs text-slate-400">{t.payroll.givenHint}</div>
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
