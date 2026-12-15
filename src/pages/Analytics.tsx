import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, Select } from '@/components/ui'
import { useEmployees, useOrders } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { formatMoney } from '@/lib/utils'
import { CURRENCIES, STATUSES, type Currency } from '@/types'

const STATUS_BAR: Record<string, string> = {
  backlog: 'bg-slate-400',
  todo: 'bg-sky-500',
  in_progress: 'bg-amber-500',
  review: 'bg-violet-500',
  shipped: 'bg-emerald-500',
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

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
  const { data: orders = [] } = useOrders()
  const { data: employees = [] } = useEmployees()
  const [currency, setCurrency] = useState<Currency>('GEL')

  const inCurrency = useMemo(
    () => orders.filter((o) => o.currency === currency),
    [orders, currency],
  )
  const total = inCurrency.reduce((s, o) => s + o.price, 0)
  const average = inCurrency.length ? total / inCurrency.length : 0

  const byMonth = useMemo(() => {
    const m = new Map<string, number>()
    for (const o of inCurrency) {
      const key = o.created_at.slice(0, 7)
      m.set(key, (m.get(key) ?? 0) + o.price)
    }
    return [...m.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, value]) => ({ month: `${month.slice(5)}/${month.slice(2, 4)}`, value }))
  }, [inCurrency])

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
          className="w-24"
          value={currency}
          onChange={(e) => setCurrency(e.target.value as Currency)}
        >
          {CURRENCIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">{t.analytics.total}</div>
          <div className="truncate text-2xl font-bold">{formatMoney(total, currency)}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{t.analytics.orders}</div>
          <div className="text-2xl font-bold">{inCurrency.length}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{t.analytics.average}</div>
          <div className="text-xl font-bold sm:text-2xl">{formatMoney(average, currency, 0)}</div>
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 text-sm font-semibold">{t.analytics.byMonth}</h2>
        <div className="h-52 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byMonth} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" fontSize={12} tickLine={false} />
              <YAxis
                fontSize={12}
                width={44}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => compact.format(v)}
              />
              <Tooltip formatter={(v) => formatMoney(Number(v), currency)} />
              <Bar dataKey="value" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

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
