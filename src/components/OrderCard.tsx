import { CalendarDays, CircleCheck, Timer, User } from 'lucide-react'
import { t } from '@/lib/strings'
import { cn, deadlineInfo, formatMoney, formatTimestamp, statusStyle, timeConsumed } from '@/lib/utils'
import type { Order } from '@/types'
import { Card } from './ui'

export function StatusBadge({ status }: { status: Order['status'] }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        statusStyle[status],
      )}
    >
      {t.status[status]}
    </span>
  )
}

interface Props {
  order: Order
  assigneeName?: string
  showPrice: boolean
  showStatus?: boolean
  /** Finished orders show end date and time spent instead of the deadline. */
  showCompletion?: boolean
  onClick?: () => void
  className?: string
}

export function OrderCard({
  order,
  assigneeName,
  showPrice,
  showStatus = true,
  showCompletion = false,
  onClick,
  className,
}: Props) {
  const dl = deadlineInfo(order.deadline, order.status)
  const completed = showCompletion && order.status === 'shipped' && order.shipped_at
  const spent = timeConsumed(order.started_at, order.shipped_at)
  return (
    <Card
      onClick={onClick}
      className={cn(
        'min-w-0 space-y-3 transition',
        onClick && 'cursor-pointer hover:shadow-md hover:ring-indigo-300',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="min-w-[8rem] flex-1">
          <p className="font-mono text-xs text-slate-400">{order.id}</p>
          <h3 className="line-clamp-2 font-semibold break-words">{order.name}</h3>
          <p className="line-clamp-2 text-sm break-words text-slate-500">{order.customer_name}</p>
        </div>
        {showStatus && <StatusBadge status={order.status} />}
      </div>

      {order.description && (
        <p className="line-clamp-2 text-sm break-words text-slate-600">{order.description}</p>
      )}

      {/* Wraps: in a narrow card the price drops under the details instead of squeezing them. */}
      <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1 border-t border-slate-100 pt-3">
        <div className="min-w-0 space-y-1 text-sm">
          {completed ? (
            <>
              <div className="flex items-start gap-1.5 text-emerald-700" title={t.field.endDate}>
                <CircleCheck size={14} className="mt-[3px] shrink-0" />
                <span className="min-w-0">{formatTimestamp(order.shipped_at)}</span>
              </div>
              <div className="flex items-start gap-1.5 text-slate-500" title={t.field.timeConsumed}>
                <Timer size={14} className="mt-[3px] shrink-0" />
                <span className="min-w-0">{spent ?? '—'}</span>
              </div>
            </>
          ) : (
            <div className={cn('flex items-start gap-1.5', dl.tone)}>
              <CalendarDays size={14} className="mt-[3px] shrink-0" />
              <span className="min-w-0">{dl.label}</span>
            </div>
          )}
          <div className="flex items-start gap-1.5 text-slate-500">
            <User size={14} className="mt-[3px] shrink-0" />
            <span className="min-w-0 break-words">{assigneeName ?? t.msg.unassigned}</span>
          </div>
        </div>
        {showPrice && (
          <div className="ml-auto shrink-0 text-right text-lg font-bold text-slate-900">
            {formatMoney(order.price, order.currency)}
          </div>
        )}
      </div>
    </Card>
  )
}
