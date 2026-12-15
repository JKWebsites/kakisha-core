import { CalendarDays, User } from 'lucide-react'
import { t } from '@/lib/strings'
import { cn, deadlineInfo, formatMoney, statusStyle } from '@/lib/utils'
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
  onClick?: () => void
  className?: string
}

export function OrderCard({
  order,
  assigneeName,
  showPrice,
  showStatus = true,
  onClick,
  className,
}: Props) {
  const dl = deadlineInfo(order.deadline, order.status)
  return (
    <Card
      onClick={onClick}
      className={cn(
        'min-w-0 space-y-3 transition',
        onClick && 'cursor-pointer hover:shadow-md hover:ring-indigo-300',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{order.name}</h3>
          <p className="truncate text-sm text-slate-500">{order.customer_name}</p>
        </div>
        {showStatus && <StatusBadge status={order.status} />}
      </div>

      {order.description && (
        <p className="line-clamp-2 text-sm break-words text-slate-600">{order.description}</p>
      )}

      <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="min-w-0 space-y-1 text-sm">
          <div className={cn('flex items-center gap-1.5', dl.tone)}>
            <CalendarDays size={14} />
            {dl.label}
          </div>
          <div className="flex items-center gap-1.5 text-slate-500">
            <User size={14} />
            {assigneeName ?? t.msg.unassigned}
          </div>
        </div>
        {showPrice && (
          <div className="shrink-0 text-right text-lg font-bold text-slate-900">
            {formatMoney(order.price, order.currency)}
          </div>
        )}
      </div>
    </Card>
  )
}
