import {
  DndContext,
  DragOverlay,
  MouseSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { ChevronDown, GripVertical } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { OrderCard } from '@/components/OrderCard'
import { OrderDialog } from '@/components/OrderDialog'
import { useAuth } from '@/lib/auth'
import { useSetStatus } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useVisibleOrders } from '@/lib/useVisibleOrders'
import { cn, statusStyle } from '@/lib/utils'
import { STATUSES, type Order, type Status } from '@/types'

function StatusPill({ status }: { status: Status }) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
        statusStyle[status],
      )}
    >
      {t.status[status]}
    </span>
  )
}

/** Desktop/tablet column (side by side, scrolls horizontally). */
function Column({ status, count, children }: { status: Status; count: number; children: ReactNode }) {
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
        <StatusPill status={status} />
        <span className="text-xs text-slate-500">{count}</span>
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-3">{children}</div>
    </section>
  )
}

/** Phone section (stacked vertically, collapsible). The whole section is a drop target. */
function Section({
  status,
  count,
  open,
  onToggle,
  children,
}: {
  status: Status
  count: number
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      className={cn(
        'rounded-xl bg-slate-100 transition',
        isOver && 'bg-indigo-100 ring-2 ring-indigo-300',
      )}
    >
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between p-3"
      >
        <span className="flex items-center gap-2">
          <StatusPill status={status} />
          <span className="text-sm text-slate-500">{count}</span>
        </span>
        <ChevronDown size={18} className={cn('text-slate-500 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-3 px-3 pb-3">
          {count === 0 && (
            <p className="py-2 text-center text-sm text-slate-400">{t.msg.emptyColumn}</p>
          )}
          {children}
        </div>
      )}
    </section>
  )
}

/**
 * wide: the whole card is the drag surface (mouse; press-and-hold on touch).
 * narrow (phones): only the grip handle drags. It has touch-action: none, so the
 * drag starts at once and the rest of the card still scrolls the page normally.
 */
function DraggableCard({
  order,
  handle,
  children,
}: {
  order: Order
  handle: boolean
  children: ReactNode
}) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: order.id })
  if (!handle) {
    return (
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        className={cn('touch-manipulation select-none', isDragging && 'opacity-30')}
      >
        {children}
      </div>
    )
  }
  return (
    <div ref={setNodeRef} className={cn('relative', isDragging && 'opacity-30')}>
      {children}
      <button
        type="button"
        aria-label={t.msg.dragHandle}
        {...listeners}
        {...attributes}
        className="absolute top-2 right-2 flex h-11 w-11 touch-none items-center justify-center rounded-lg text-slate-400 active:bg-slate-100 active:text-slate-600"
      >
        <GripVertical size={22} />
      </button>
    </div>
  )
}

export default function Kanban() {
  const { isManager } = useAuth()
  const { orders, nameOf, isLoading } = useVisibleOrders()
  const setStatus = useSetStatus()
  const wide = useMediaQuery('(min-width: 768px)')
  const [active, setActive] = useState<Order | null>(null)
  const [editing, setEditing] = useState<Order | null>(null)
  const [collapsed, setCollapsed] = useState<Set<Status>>(new Set(['shipped']))

  // Wide: whole card drags (touch = press and hold so swipes still scroll).
  const wideSensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )
  // Phones: the grip handle drags immediately (mouse and touch via pointer events).
  const narrowSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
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

  const toggle = (s: Status) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (!next.delete(s)) next.add(s)
      return next
    })

  const card = (o: Order) => (
    <OrderCard
      order={o}
      assigneeName={nameOf(o.assigned_to)}
      showPrice={isManager}
      showStatus={false}
      className={wide ? undefined : 'pr-14'}
      onClick={() => setEditing(o)}
    />
  )

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.nav.kanban}</h1>
      {isLoading && <p className="text-slate-500">{t.msg.loading}</p>}

      <DndContext
        sensors={wide ? wideSensors : narrowSensors}
        onDragStart={onStart}
        onDragEnd={onEnd}
        onDragCancel={() => setActive(null)}
      >
        {wide ? (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {STATUSES.map((s) => {
              const items = orders.filter((o) => o.status === s)
              return (
                <Column key={s} status={s} count={items.length}>
                  {items.map((o) => (
                    <DraggableCard key={o.id} order={o} handle={!wide}>
                      {card(o)}
                    </DraggableCard>
                  ))}
                </Column>
              )
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {STATUSES.map((s) => {
              const items = orders.filter((o) => o.status === s)
              return (
                <Section
                  key={s}
                  status={s}
                  count={items.length}
                  open={!collapsed.has(s)}
                  onToggle={() => toggle(s)}
                >
                  {items.map((o) => (
                    <DraggableCard key={o.id} order={o} handle={!wide}>
                      {card(o)}
                    </DraggableCard>
                  ))}
                </Section>
              )
            })}
          </div>
        )}

        <DragOverlay>
          {active && (
            <div className={cn('rotate-2 shadow-xl', wide ? 'w-68' : 'w-[calc(100vw-3.5rem)]')}>
              {card(active)}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {editing && (
        <OrderDialog key={editing.id} order={editing} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}
