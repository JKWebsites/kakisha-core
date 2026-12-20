import { useState } from 'react'
import { OrderDialog } from '@/components/OrderDialog'
import { Button, Card } from '@/components/ui'
import { useMarkRead, useNotifications, useOrders } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { cn, formatTimestamp } from '@/lib/utils'
import type { AppNotification, Order } from '@/types'

const time = (iso: string) =>
  new Intl.DateTimeFormat('ka-GE', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export default function Notifications() {
  const { data: notes = [], isLoading, error } = useNotifications()
  const { data: orders = [] } = useOrders()
  const mark = useMarkRead()
  const [open, setOpen] = useState<Order | null>(null)
  const unread = notes.filter((n) => !n.read_at)

  const select = (n: AppNotification) => {
    if (!n.read_at) mark.mutate([n.id])
    const order = orders.find((o) => o.id === n.order_id)
    if (order) setOpen(order)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.nav.notifications}</h1>
        {unread.length > 0 && (
          <Button type="button" variant="secondary" disabled={mark.isPending} onClick={() => mark.mutate(undefined)}>
            {t.notif.markAll}
          </Button>
        )}
      </div>

      {error ? (
        <Card className="text-sm text-red-600">{(error as Error).message}</Card>
      ) : isLoading ? (
        <div className="p-8 text-center text-slate-500">{t.msg.loading}</div>
      ) : notes.length === 0 ? (
        <Card className="text-center text-sm text-slate-500">{t.notif.empty}</Card>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => select(n)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl p-3 text-left shadow-sm ring-1 transition',
                  n.read_at ? 'bg-white ring-slate-200' : 'bg-indigo-50 ring-indigo-200',
                )}
              >
                <span
                  className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-indigo-600')}
                  aria-label={n.read_at ? undefined : t.notif.unread(1)}
                />
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-sm break-words', !n.read_at && 'font-semibold')}>{n.body}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {formatTimestamp(n.created_at)} · {time(n.created_at)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && <OrderDialog order={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
