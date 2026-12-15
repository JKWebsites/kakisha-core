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
import { useState } from 'react'
import { OrderCard } from '@/components/OrderCard'
import { OrderDialog } from '@/components/OrderDialog'
import { useAuth } from '@/lib/auth'
import { useSetStatus } from '@/lib/hooks'
import { t } from '@/lib/strings'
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

export default function Kanban() {
  const { isManager } = useAuth()
  const { orders, nameOf, isLoading } = useVisibleOrders()
  const setStatus = useSetStatus()
  const [active, setActive] = useState<Order | null>(null)
  const [editing, setEditing] = useState<Order | null>(null)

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
      <DndContext
        sensors={sensors}
        onDragStart={onStart}
        onDragEnd={onEnd}
        onDragCancel={() => setActive(null)}
      >
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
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

      {editing && (
        <OrderDialog key={editing.id} order={editing} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}
