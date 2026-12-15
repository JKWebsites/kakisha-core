import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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

const STATUS_COLORS = ['#94a3b8', '#0ea5e9', '#f59e0b', '#8b5cf6', '#10b981']

export default function Analytics() {
  const { data: orders = [] } = useOrders()
  const { data: employees = [] } = useEmployees()
  const [currency, setCurrency] = useState<Currency>('GEL')

  const inCurrency = useMemo(
    () => orders.filter((o) => o.currency === currency),
    [orders, currency],
  )
  const total = inCurrency.reduce((s, o) => s + o.price, 0)

  const byMonth = useMemo(() => {
    const m = new Map<string, number>()
    for (const o of inCurrency) {
      const key = o.created_at.slice(0, 7)
      m.set(key, (m.get(key) ?? 0) + o.price)
    }
    return [...m.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([month, value]) => ({ month, value }))
  }, [inCurrency])

  const byStatus = STATUSES.map((s) => ({
    name: t.status[s],
    value: orders.filter((o) => o.status === s).length,
  }))

  const byEmployee = employees
    .map((e) => ({
      name: e.full_name.split(' ')[0],
      value: orders.filter((o) => o.assigned_to === e.id && o.status !== 'shipped').length,
    }))
    .filter((x) => x.value > 0)

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t.nav.analytics}</h1>
        <Select className="w-28" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
          {CURRENCIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <div className="text-xs text-slate-500">{t.analytics.total}</div>
          <div className="text-2xl font-bold">{formatMoney(total, currency)}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500">{t.analytics.orders}</div>
          <div className="text-2xl font-bold">{inCurrency.length}</div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">{t.analytics.byMonth}</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={byMonth}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} width={48} />
                <Tooltip formatter={(v) => formatMoney(Number(v), currency)} />
                <Bar dataKey="value" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold">{t.analytics.byStatus}</h2>
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={byStatus} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} fontSize={12} />
                <YAxis type="category" dataKey="name" fontSize={12} width={90} />
                <Tooltip />
                <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                  {byStatus.map((_, i) => (
                    <Cell key={i} fill={STATUS_COLORS[i]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold">{t.analytics.byEmployee}</h2>
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={byEmployee}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} width={32} />
                <Tooltip />
                <Bar dataKey="value" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  )
}
