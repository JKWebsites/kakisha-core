import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { OrderCard } from '@/components/OrderCard'
import { OrderDialog } from '@/components/OrderDialog'
import { Select } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { useSetStatus } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn, statusStyle } from '@/lib/utils'
import { useVisibleOrders } from '@/lib/useVisibleOrders'
import { STATUSES, type Order, type Status } from '@/types'

function Column({ status, count, children }: { status: Status; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      className={cn(
        'flex w-72 shrink-0 flex-col rounded-xl bg-slate-100 p-3 transition',
        isOver && 'bg-indigo-100 ring-2 ring-indigo-300',
      )}
    >
      <header className="mb-3 flex items-center justify-between">
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', statusStyle[status])}>
          {t.status[status]}
        </span>
        <span className="text-xs text-slate-500">{count}</span>
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-3">{children}</div>
    </section>
  )
}

function DraggableCard({
  order,
  children,
}: {
  order: Order
  children: React.ReactNode
}) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: order.id })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn('touch-manipulation', isDragging && 'opacity-30')}
    >
      {children}
    </div>
  )
}

/** Phone layout: stacked, collapsible columns; status changes via a dropdown (no dragging). */
function MobileBoard({
  orders,
  card,
  onMove,
}: {
  orders: Order[]
  card: (o: Order) => React.ReactNode
  onMove: (id: string, status: Status) => void
}) {
  const [collapsed, setCollapsed] = useState<Set<Status>>(new Set(['shipped']))
  const toggle = (s: Status) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (!next.delete(s)) next.add(s)
      return next
    })

  return (
    <div className="space-y-3">
      {STATUSES.map((s) => {
        const items = orders.filter((o) => o.status === s)
        const open = !collapsed.has(s)
        return (
          <section key={s} className="rounded-xl bg-slate-100">
            <button
              onClick={() => toggle(s)}
              aria-expanded={open}
              className="flex w-full items-center justify-between p-3"
            >
              <span className="flex items-center gap-2">
                <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', statusStyle[s])}>
                  {t.status[s]}
                </span>
                <span className="text-sm text-slate-500">{items.length}</span>
              </span>
              <ChevronDown size={18} className={cn('text-slate-500 transition', open && 'rotate-180')} />
            </button>
            {open && (
              <div className="space-y-3 px-3 pb-3">
                {items.length === 0 && (
                  <p className="py-2 text-center text-sm text-slate-400">{t.msg.emptyColumn}</p>
                )}
                {items.map((o) => (
                  <div key={o.id} className="space-y-1.5">
                    {card(o)}
                    <Select
                      aria-label={t.msg.changeStatus}
                      className="h-9 text-xs"
                      value={o.status}
                      onChange={(e) => onMove(o.id, e.target.value as Status)}
                    >
                      {STATUSES.map((opt) => (
                        <option key={opt} value={opt}>
                          {t.msg.changeStatus}: {t.status[opt]}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

export default function Kanban() {
  const { isManager } = useAuth()
  const { orders, nameOf, isLoading } = useVisibleOrders()
  const setStatus = useSetStatus()
  const [active, setActive] = useState<Order | null>(null)
  const [editing, setEditing] = useState<Order | null>(null)
  const wide = useMediaQuery('(min-width: 768px)')

  // Press-and-hold on touch so vertical/horizontal scrolling still works.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )

  const onStart = (e: DragStartEvent) =>
    setActive(orders.find((o) => o.id === e.active.id) ?? null)

  const onEnd = (e: DragEndEvent) => {
    setActive(null)
    const order = orders.find((o) => o.id === e.active.id)
    const target = e.over?.id as Status | undefined
    if (order && target && target !== order.status) {
      setStatus.mutate({ id: order.id, status: target })
    }
  }

  const card = (o: Order) => (
    <OrderCard
      order={o}
      assigneeName={nameOf(o.assigned_to)}
      showPrice={isManager}
      showStatus={false}
      onClick={() => setEditing(o)}
    />
  )

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.nav.kanban}</h1>
      {isLoading && <p className="text-slate-500">{t.msg.loading}</p>}
      {!wide && (
        <MobileBoard
          orders={orders}
          card={card}
          onMove={(id, status) => setStatus.mutate({ id, status })}
        />
      )}
      {wide && (
      <DndContext
        sensors={sensors}
        onDragStart={onStart}
        onDragEnd={onEnd}
        onDragCancel={() => setActive(null)}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STATUSES.map((s) => {
            const items = orders.filter((o) => o.status === s)
            return (
              <Column key={s} status={s} count={items.length}>
                {items.map((o) => (
                  <DraggableCard key={o.id} order={o}>
                    {card(o)}
                  </DraggableCard>
                ))}
              </Column>
            )
          })}
        </div>
        <DragOverlay>
          {active && (
            <div className="w-68 rotate-2 shadow-xl">{card(active)}</div>
          )}
        </DragOverlay>
      </DndContext>
      )}

      {editing && (
        <OrderDialog key={editing.id} order={editing} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}
