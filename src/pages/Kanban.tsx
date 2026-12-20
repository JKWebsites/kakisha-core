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
import { useMemo, useRef, useState, type CSSProperties, type ReactNode, type TouchEvent } from 'react'
import { OrderCard } from '@/components/OrderCard'
import { OrderDialog } from '@/components/OrderDialog'
import { useAuth } from '@/lib/auth'
import { useClaimOrder, useSetStatus } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useVisibleOrders } from '@/lib/useVisibleOrders'
import { cn, statusStyle } from '@/lib/utils'
import { BOARD_STATUSES as STATUSES, type Order, type Status } from '@/types'

/**
 * Touch press-and-hold needed to pick a card up on phones. 500 ms matches the native
 * long-press feel (iOS ~500 ms, Android ~400 ms): fast enough not to feel stuck, slow
 * enough that a tap or the start of a scroll is never mistaken for a drag.
 */
const HOLD_MS = 500

/** Shipped orders leave the board this many days after they were shipped. */
const SHIPPED_VISIBLE_DAYS = 14

/** Specialists move an order one step at a time and never back into the backlog. */
const isStep = (from: Status, to: Status) =>
  to !== 'backlog' && Math.abs(STATUSES.indexOf(to) - STATUSES.indexOf(from)) === 1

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

/** Desktop/tablet column: shares the free width equally, scrolls horizontally below 18rem each. */
function Column({ status, count, children }: { status: Status; count: number; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      className={cn(
        'flex min-w-72 flex-1 basis-72 flex-col rounded-xl bg-slate-100 p-3 transition',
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
 * The whole card is the drag surface (mouse: drag; touch: press and hold).
 * While a finger is down and the hold is still running, the card plays a press-in
 * animation so the user can see the hold is registering. Letting go or swiping
 * (scroll) cancels it.
 */
function DraggableCard({
  order,
  holdMs,
  children,
}: {
  order: Order
  holdMs: number
  children: ReactNode
}) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: order.id })
  const [pressing, setPressing] = useState(false)
  const origin = useRef<{ x: number; y: number } | null>(null)

  const { onTouchStart: dndTouchStart, ...otherListeners } = (listeners ?? {}) as Record<
    string,
    ((e: TouchEvent<HTMLDivElement>) => void) | undefined
  >

  const stop = () => {
    origin.current = null
    setPressing(false)
  }

  return (
    <div
      ref={setNodeRef}
      {...otherListeners}
      {...attributes}
      onTouchStart={(e) => {
        dndTouchStart?.(e)
        const t = e.touches[0]
        origin.current = { x: t.clientX, y: t.clientY }
        setPressing(true)
      }}
      onTouchMove={(e) => {
        const o = origin.current
        const t = e.touches[0]
        if (o && Math.hypot(t.clientX - o.x, t.clientY - o.y) > 10) stop()
      }}
      onTouchEnd={stop}
      onTouchCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      style={{ '--hold-ms': `${holdMs}ms` } as CSSProperties}
      className={cn(
        'touch-manipulation rounded-xl select-none [-webkit-touch-callout:none]',
        pressing && !isDragging && 'animate-hold',
        isDragging && 'opacity-30',
      )}
    >
      {children}
    </div>
  )
}

export default function Kanban() {
  const { isManager, effectiveUserId, viewAs, demo } = useAuth()
  const { orders: allOrders, nameOf, isLoading } = useVisibleOrders({ includeUnassigned: true })
  const orders = useMemo(() => {
    const cutoff = Date.now() - SHIPPED_VISIBLE_DAYS * 86_400_000
    return allOrders.filter(
      (o) => !(o.status === 'shipped' && o.shipped_at && new Date(o.shipped_at).getTime() < cutoff),
    )
  }, [allOrders])
  const [notice, setNotice] = useState('')
  const noticeTimer = useRef<number | undefined>(undefined)
  const flash = (msg: string) => {
    setNotice(msg)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 4000)
  }
  const setStatus = useSetStatus()
  const claim = useClaimOrder()
  const wide = useMediaQuery('(min-width: 768px)')
  const [active, setActive] = useState<Order | null>(null)
  const [activeWidth, setActiveWidth] = useState<number | null>(null)
  const [editing, setEditing] = useState<Order | null>(null)
  const [collapsed, setCollapsed] = useState<Set<Status>>(new Set(['shipped']))

  const holdMs = wide ? 250 : HOLD_MS

  // Mouse drags at once. Touch needs a press-and-hold (0.5 s on phones, shorter on
  // wider screens), so a quick tap opens the order and a swipe still scrolls.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: holdMs, tolerance: 10 },
    }),
  )

  const onStart = (e: DragStartEvent) => {
    setActive(orders.find((o) => o.id === e.active.id) ?? null)
    setActiveWidth(e.active.rect.current.initial?.width ?? null) // dragged card keeps its column width
    try {
      navigator.vibrate?.(30) // haptic tick on devices that support it
    } catch {
      /* not supported */
    }
  }

  const onEnd = (e: DragEndEvent) => {
    setActive(null)
    const order = orders.find((o) => o.id === e.active.id)
    const target = e.over?.id as Status | undefined
    if (!order || !target) return
    // Managers and developers move cards freely. Specialists keep the flow.
    if (!isManager) {
      if (order.assigned_to === null) {
        // The only thing they may do with an unassigned backlog order: take it, into "to do".
        if (order.status === 'backlog' && target === 'todo' && effectiveUserId) {
          claim.mutate({ id: order.id, userId: effectiveUserId, asSpecialist: !demo && !viewAs })
        } else if (target !== order.status) {
          flash(t.claimBlocked)
        }
        return
      }
      if (target !== order.status && !isStep(order.status, target)) {
        flash(t.flowBlocked)
        return
      }
    }
    if (target !== order.status) setStatus.mutate({ id: order.id, status: target })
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
      showCompletion
      onClick={() => setEditing(o)}
    />
  )

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.nav.kanban}</h1>
      {isLoading && <p className="text-slate-500">{t.msg.loading}</p>}
      {notice && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {notice}
        </p>
      )}
      {!isManager && orders.some((o) => o.assigned_to === null) && (
        <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">{t.claimHint}</p>
      )}

      <DndContext
        sensors={sensors}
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
                    <DraggableCard key={o.id} order={o} holdMs={holdMs}>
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
                    <DraggableCard key={o.id} order={o} holdMs={holdMs}>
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
            <div
              className={cn('rotate-2 shadow-xl', !wide && 'w-[calc(100vw-3.5rem)]')}
              style={wide ? { width: activeWidth ?? 272 } : undefined}
            >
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
