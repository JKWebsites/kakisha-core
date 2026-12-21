import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { OrderCard } from '@/components/OrderCard'
import { OrderDialog } from '@/components/OrderDialog'
import { Button, Card, Input, Pager, Select } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { usePaging } from '@/lib/usePaging'
import { t } from '@/lib/strings'
import { daysUntil } from '@/lib/utils'
import { useVisibleOrders } from '@/lib/useVisibleOrders'
import { STATUSES, isDead, type Order, type Status } from '@/types'

export default function Home() {
  const { isManager } = useAuth()
  const { orders, nameOf, isLoading, error } = useVisibleOrders({ includeUnassigned: true })
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status | ''>('')
  const [editing, setEditing] = useState<Order | null>(null)
  const [creating, setCreating] = useState(false)

  // Fresh = unassigned backlog orders a specialist can pick up. They are listed for
  // specialists but not counted in their personal numbers.
  const isFresh = (o: Order) => !isManager && o.assigned_to === null
  const hasFresh = orders.some(isFresh)

  const stats = useMemo(() => {
    const active = orders.filter((o) => o.status !== 'shipped' && !isDead(o.status) && (isManager || o.assigned_to !== null))
    const days = (o: Order) => daysUntil(o.deadline)
    return {
      active: active.length,
      dueWeek: active.filter((o) => (days(o) ?? 99) >= 0 && (days(o) ?? 99) <= 7).length,
      overdue: active.filter((o) => (days(o) ?? 0) < 0).length,
      shipped: orders.filter((o) => o.status === 'shipped').length,
    }
  }, [orders, isManager])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return orders
      .filter((o) => !status || o.status === status)
      .filter(
        (o) =>
          !q ||
          o.id.toLowerCase().includes(q) ||
          o.name.toLowerCase().includes(q) ||
          o.customer_name.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        // fresh first (specialists), shipped last, then nearest deadline first
        if (isFresh(a) !== isFresh(b)) return isFresh(a) ? -1 : 1
        const aEnd = a.status === 'shipped' || isDead(a.status)
        const bEnd = b.status === 'shipped' || isDead(b.status)
        if (aEnd !== bEnd) return aEnd ? 1 : -1
        return (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999')
      })
  }, [orders, query, status, isManager])

  const paging = usePaging(filtered, 12, `${query}|${status}`)

  const tiles = [
    { label: t.stats.active, value: stats.active, tone: 'text-slate-900' },
    { label: t.stats.dueWeek, value: stats.dueWeek, tone: 'text-amber-600' },
    { label: t.stats.overdue, value: stats.overdue, tone: 'text-red-600' },
    { label: t.stats.shipped, value: stats.shipped, tone: 'text-emerald-600' },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.nav.home}</h1>
        {isManager && (
          <Button onClick={() => setCreating(true)}>
            <Plus size={16} />
            {t.action.newOrder}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((s) => (
          <Card key={s.label}>
            <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{s.label}</div>
            <div className={`text-3xl font-bold ${s.tone}`}>{s.value}</div>
          </Card>
        ))}
      </div>

      {/* page changes scroll here, so the search and filter stay above the cards */}
      <div ref={paging.listRef} className="scroll-below-status flex flex-col gap-2 [overflow-anchor:none] sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute top-3 left-3 text-slate-400" />
          <Input
            className="pl-9"
            placeholder={t.msg.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select
          className="sm:w-48"
          value={status}
          onChange={(e) => setStatus(e.target.value as Status | '')}
        >
          <option value="">{t.msg.all}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t.status[s]}
            </option>
          ))}
        </Select>
      </div>

      {hasFresh && (
        <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">{t.freshHint}</p>
      )}

      {isLoading && <p className="text-slate-500">{t.msg.loading}</p>}
      {error && <p className="text-red-600">{error.message}</p>}
      {!isLoading && filtered.length === 0 && (
        <p className="py-10 text-center text-slate-500">{t.msg.noOrders}</p>
      )}

      <div>
        <div key={paging.page} className="anim-fade-up grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {paging.items.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              assigneeName={nameOf(o.assigned_to)}
              showPrice={isManager}
              className={isFresh(o) ? 'bg-indigo-50/60 ring-indigo-300' : undefined}
              onClick={() => setEditing(o)}
            />
          ))}
        </div>
        <Pager page={paging.page} pages={paging.pages} onChange={paging.setPage} />
      </div>

      {(creating || editing) && (
        <OrderDialog
          key={editing?.id ?? 'new'}
          order={editing}
          onClose={() => {
            setCreating(false)
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
