import { useEntries, usePayments } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { formatMoney } from '@/lib/utils'
import type { Order } from '@/types'
import { OrderEntries } from './OrderEntries'

/** Cancelled / problem orders: money returned to the client and money gained elsewhere. Managers only. */
export function RefundBuyout({ order }: { order: Order }) {
  const { data: entries = [] } = useEntries()
  const { data: payments = [] } = usePayments()
  const d = t.entry.dead
  const sum = (kind: string) =>
    entries.filter((e) => e.order_id === order.id && e.kind === kind).reduce((s, e) => s + e.amount, 0)
  const salary = payments.filter((p) => p.order_id === order.id).reduce((s, p) => s + p.amount, 0)
  // what really happened with the money of this order
  const net = sum('income') - sum('refund') + sum('buyout') - sum('material') - salary

  return (
    <section className="space-y-3 rounded-xl border border-red-200 bg-red-50/40 p-3">
      <div>
        <h3 className="text-sm font-semibold">{d.title}</h3>
        <p className="text-xs text-slate-500">{d.hint}</p>
      </div>
      <OrderEntries order={order} kind="refund" />
      <OrderEntries order={order} kind="buyout" />
      <div className="flex items-baseline justify-between gap-3 rounded-lg bg-white px-3 py-2 text-sm">
        <span className="text-slate-500">{d.net}</span>
        <span className={net < 0 ? 'font-bold text-red-600' : 'font-bold text-emerald-600'}>
          {formatMoney(net, order.currency)}
        </span>
      </div>
    </section>
  )
}
