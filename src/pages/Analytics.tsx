import { useMemo } from 'react'
import { CustomRange, PeriodSelect } from '@/components/PeriodPicker'
import { Card } from '@/components/ui'
import { useEmployees, useEntries, useOrders, usePayments } from '@/lib/hooks'
import { salaryLeft, salaryPaid, sumAmounts } from '@/lib/salary'
import { t } from '@/lib/strings'
import { usePeriod } from '@/lib/usePeriod'
import { formatMoney, toIsoDate } from '@/lib/utils'
import { CURRENCIES, STATUSES, type Currency } from '@/types'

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
  const { data: payments = [] } = usePayments()
  const { data: entries = [] } = useEntries()

  // Orders taken (created) within the selected period.
  const orders = useMemo(() => {
    const start = state.range.start.getTime()
    const end = state.range.end.getTime()
    return allOrders.filter((o) => {
      const ts = new Date(o.created_at).getTime()
      return ts >= start && ts <= end
    })
  }, [allOrders, state.range])

  // Per currency, by the date money actually moved: received from clients, spent on materials
  // and salary. Outstanding is today's balance over all orders, whatever the period.
  const from = toIsoDate(state.range.start)
  const to = toIsoDate(state.range.end)
  const moved = [...entries, ...payments.map((p) => ({ ...p, kind: 'salary' as const }))].filter(
    (x) => x.paid_on >= from && x.paid_on <= to,
  )
  const totals = CURRENCIES.map((c) => {
    const sum = (kind: 'income' | 'material' | 'salary') =>
      moved.filter((x) => x.currency === c && x.kind === kind).reduce((s, x) => s + x.amount, 0)
    const received = sum('income')
    const materials = sum('material')
    const salary = sum('salary')
    const outstanding = allOrders
      .filter((o) => o.currency === c)
      .reduce((s, o) => s + Math.max(0, o.price - o.paid), 0)
    return {
      currency: c,
      received,
      materials,
      salary,
      spent: materials + salary,
      profit: received - materials - salary,
      outstanding,
      used: received + materials + salary + outstanding > 0,
    }
  }).filter((x) => x.used)

  // Unpaid salary of finished orders (due now) plus unfinished ones (still to come).
  const owedBy = employees
    .map((e) => {
      const left = salaryLeft(allOrders, payments, e.id)
      return {
        id: e.id,
        name: e.full_name,
        rows: sumAmounts(left),
        due: sumAmounts(left.filter((x) => x.done)),
        upcoming: sumAmounts(left.filter((x) => !x.done)),
      }
    })
    .filter((x) => x.rows.length > 0)
  const amountOf = (rows: { currency: string; amount: number }[], c: string) =>
    rows.find((r) => r.currency === c)?.amount ?? 0
  const owedParts = (x: { due: typeof owedBy[0]['due']; upcoming: typeof owedBy[0]['upcoming'] }, c: Currency) =>
    t.payroll.owedParts(formatMoney(amountOf(x.due, c), c), formatMoney(amountOf(x.upcoming, c), c))
  const salaryCards = [
    {
      title: t.payroll.given,
      hint: t.payroll.givenHint,
      rows: salaryPaid(payments, state.range.start, state.range.end),
      people: [] as typeof owedBy,
      split: false,
    },
    {
      title: t.payroll.owed,
      hint: t.payroll.owedHint,
      rows: sumAmounts(owedBy.flatMap((x) => x.rows)),
      people: owedBy,
      split: true,
    },
  ]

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
          <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.analytics.orders}</div>
          <div className="text-2xl font-bold">{orders.length}</div>
        </Card>
        {salaryCards.map((card) => (
          <Card key={card.title} className="col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{card.title}</div>
            {card.rows.length === 0 ? (
              <div className="text-2xl font-bold">—</div>
            ) : (
              card.rows.map((x) => (
                <div key={x.currency} className="text-xl font-bold break-words sm:text-2xl">
                  {formatMoney(x.amount, x.currency)}
                  {card.split && (
                    <div className="text-xs font-normal text-slate-500">
                      {owedParts(
                        {
                          due: sumAmounts(owedBy.flatMap((p) => p.due)),
                          upcoming: sumAmounts(owedBy.flatMap((p) => p.upcoming)),
                        },
                        x.currency,
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
            {card.people.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-sm">
                {card.people.map((person) => (
                  <li key={person.id} className="flex flex-wrap justify-between gap-x-3">
                    <span className="break-words text-slate-600">{person.name}</span>
                    <span className="text-right font-semibold tabular-nums">
                      {person.rows.map((x) => formatMoney(x.amount, x.currency)).join(' · ')}
                      {person.rows.map((x) => (
                        <span key={x.currency} className="block text-xs font-normal text-slate-500">
                          {owedParts(person, x.currency)}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-1 text-xs text-slate-400">{card.hint}</div>
          </Card>
        ))}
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
