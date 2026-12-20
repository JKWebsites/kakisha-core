import { useState } from 'react'
import { deadMoney } from '@/lib/expected'
import { useAddEntry, useDeleteEntry, useEntries, usePayments, useSetDeadMoney } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { formatDate, formatMoney, toIsoDate } from '@/lib/utils'
import type { Order } from '@/types'
import { Button, NumberInput } from './ui'

/** Cancelled / problem orders: money returned to the client and money gained elsewhere. Managers only. */
export function RefundBuyout({ order }: { order: Order }) {
  const { data: entries = [] } = useEntries()
  const add = useAddEntry()
  const del = useDeleteEntry()
  const save = useSetDeadMoney()
  const { data: payments = [] } = usePayments()
  const paidSalary = payments.filter((p) => p.order_id === order.id).reduce((s, p) => s + p.amount, 0)
  const [refund, setRefund] = useState(order.refund_due)
  const [buyout, setBuyout] = useState(order.buyout_due)
  const [error, setError] = useState('')
  const d = t.entry.dead
  const money = (v: number) => formatMoney(v, order.currency)
  const m = deadMoney(order, entries)
  const mine = entries.filter((e) => e.order_id === order.id)
  const sum = (kind: string) => mine.filter((e) => e.kind === kind).reduce((s, e) => s + e.amount, 0)
  const net = sum('income') - m.refunded + m.bought - sum('material') - paidSalary
  const fail = { onError: (err: Error) => setError(err.message) }

  // keeps the typed amount; recording moves the remaining part into the history
  const part = (kind: 'refund' | 'buyout') => {
    const typed = kind === 'refund' ? refund : buyout
    const left = kind === 'refund' ? Math.max(0, typed - m.refunded) : Math.max(0, typed - m.bought)
    return { typed, left }
  }
  const saveAmounts = () => {
    setError('')
    save.mutate({ id: order.id, refund_due: refund, buyout_due: buyout }, fail)
  }
  const record = (kind: 'refund' | 'buyout') => {
    setError('')
    const { left } = part(kind)
    if (left <= 0) return
    save.mutate(
      { id: order.id, refund_due: refund, buyout_due: buyout },
      {
        ...fail,
        onSuccess: () =>
          add.mutate(
            { order_id: order.id, kind, amount: left, currency: order.currency, note: '', paid_on: toIsoDate(new Date()) },
            fail,
          ),
      },
    )
  }
  const history = mine.filter((e) => e.kind === 'refund' || e.kind === 'buyout')

  const block = (kind: 'refund' | 'buyout') => {
    const isRefund = kind === 'refund'
    const value = isRefund ? refund : buyout
    const { left } = part(kind)
    return (
      <div className="space-y-2 rounded-lg border border-slate-200 p-3">
        <label className="block text-slate-500">{isRefund ? d.refund : d.buyout}</label>
        <NumberInput value={value} onValue={isRefund ? setRefund : setBuyout} />
        <div className="flex justify-between gap-3 text-sm">
          <span className="text-slate-500">{isRefund ? d.refunded : d.bought}</span>
          <span className="font-medium">{money(isRefund ? m.refunded : m.bought)}</span>
        </div>
        <div className="flex justify-between gap-3 text-sm">
          <span className="text-slate-500">{d.left}</span>
          <span className={left > 0 ? 'font-medium text-amber-600' : 'font-medium text-slate-400'}>{money(left)}</span>
        </div>
        <Button type="button" disabled={left <= 0 || add.isPending || save.isPending} onClick={() => record(kind)}>
          {isRefund ? d.refundBtn : d.buyoutBtn}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded-lg border border-red-200 bg-red-50/40 p-3 text-sm">
      <h3 className="font-semibold">{d.title}</h3>
      <p className="text-xs text-slate-500">{d.hint}</p>
      {block('refund')}
      {block('buyout')}
      <div className="flex items-start justify-between gap-3">
        <Button type="button" variant="secondary" onClick={saveAmounts} disabled={save.isPending}>
          {d.save}
        </Button>
        <div className="text-right">
          <div className="text-xs text-slate-500">{d.net}</div>
          <div className={net < 0 ? 'font-semibold text-red-600' : 'font-semibold text-emerald-600'}>{money(net)}</div>
          <div className="text-[11px] text-slate-400">{d.netHint}</div>
        </div>
      </div>
      {history.length > 0 && (
        <ul className="space-y-1 border-t border-slate-200 pt-2">
          {history.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600">
                {formatDate(e.paid_on)} · {e.kind === 'refund' ? d.refunded : d.bought}
              </span>
              <span className="flex items-center gap-2">
                <span className="font-medium">{money(e.amount)}</span>
                <button type="button" title="წაშლა" className="text-xs text-red-600 hover:underline" onClick={() => del.mutate(e.id)}>
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-red-600">{error}</p>}
    </div>
  )
}
