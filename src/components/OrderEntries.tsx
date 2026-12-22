import { useState, type FormEvent } from 'react'
import { useAddEntry, useDeleteEntry, useEntries, useSetMaterialsDone, useSetRefundDone } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { formatDate, formatMoney, toIsoDate } from '@/lib/utils'
import type { Order, OrderEntry } from '@/types'
import { PaidWith } from './PaidWith'
import { Button, ConfirmDialog, Input } from './ui'

/**
 * Dated money of one order: received, spent on materials, returned to the client, or gained from
 * a buyout. Materials and refunds also have a planned amount and a "finished" button. Managers only.
 */
export function OrderEntries({
  order,
  kind,
}: {
  order: Order
  kind: 'income' | 'material' | 'refund' | 'buyout'
}) {
  const { data: entries = [], error: loadError } = useEntries()
  const add = useAddEntry()
  const del = useDeleteEntry()
  const setMaterialsDone = useSetMaterialsDone()
  const setRefundDone = useSetRefundDone()
  const [adding, setAdding] = useState(false)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState('')
  const [note, setNote] = useState('')
  const [debtId, setDebtId] = useState('')
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState<OrderEntry | null>(null)

  const text = t.entry[kind]
  const rows = entries.filter((e) => e.order_id === order.id && e.kind === kind)
  const total = rows.reduce((s, e) => s + e.amount, 0)
  const left = Math.max(0, order.price - total)
  const over = kind === 'income' && Number(amount) > left
  // materials and refunds: a plan, and the rest still counts as expected until marked finished
  const plan =
    kind === 'material'
      ? { text: t.entry.material, amount: order.expenses, done: order.materials_done, set: setMaterialsDone }
      : kind === 'refund'
        ? { text: t.entry.refund, amount: order.refund_due, done: order.refund_done, set: setRefundDone }
        : null
  const planLeft = plan ? Math.max(0, plan.amount - total) : 0

  const open = () => {
    setAmount('')
    setDate(toIsoDate(new Date()))
    setNote('')
    setDebtId('')
    setError('')
    setAdding(true)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    add.mutate(
      {
        order_id: order.id,
        kind,
        amount: Number(amount),
        currency: order.currency,
        note: note.trim(),
        paid_on: date,
        debt_id: kind === 'material' && debtId ? debtId : null,
      },
      { onSuccess: () => setAdding(false), onError: (err) => setError(err.message) },
    )
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm">
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{text.total}</span>
        <span className="font-bold">{formatMoney(total, order.currency)}</span>
      </div>

      {plan && (
        <>
          <div className="flex justify-between gap-3">
            <span className="text-slate-500">{kind === 'refund' ? t.entry.refund.planned : t.entry.material.planned}</span>
            <span className="font-medium">{formatMoney(plan.amount, order.currency)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-slate-500">{plan.text.left}</span>
            <span className={plan.done ? 'font-medium text-slate-400' : 'font-medium text-amber-600'}>
              {formatMoney(plan.done ? 0 : planLeft, order.currency)}
            </span>
          </div>
        </>
      )}

      {rows.length > 0 && (
        <ul className="divide-y divide-slate-100 border-t border-slate-200">
          {rows.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 break-words">
                <div className="font-medium">{formatMoney(x.amount, x.currency)}</div>
                <div className="text-xs text-slate-500">
                  {formatDate(x.paid_on)}
                  {x.debt_id && ` · ${t.debt.onDebt}`}
                  {x.note && ` · ${x.note}`}
                </div>
              </div>
              <Button type="button" variant="secondary" onClick={() => setRemoving(x)}>
                {t.action.delete}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={submit} className="space-y-2 border-t border-slate-200 pt-2">
          <Input
            type="number"
            min="0.01"
            step="0.01"
            required
            autoFocus
            placeholder={t.payroll.amount}
            aria-label={t.payroll.amount}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Input type="date" required aria-label={t.entry.date} value={date} onChange={(e) => setDate(e.target.value)} />
          <Input placeholder={t.payroll.note} aria-label={t.payroll.note} value={note} onChange={(e) => setNote(e.target.value)} />
          {kind === 'material' && <PaidWith currency={order.currency} value={debtId} onChange={setDebtId} />}
          {over && <p className="text-xs text-amber-600">{t.entry.over}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
              {t.action.cancel}
            </Button>
            <Button type="submit" disabled={add.isPending}>
              {t.action.save}
            </Button>
          </div>
        </form>
      ) : (
        <Button type="button" variant="secondary" onClick={open}>
          {text.add}
        </Button>
      )}
      {plan && !adding && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
          {plan.done ? (
            <>
              <span className="text-xs text-emerald-600">{plan.text.done}</span>
              <Button
                type="button"
                variant="secondary"
                disabled={plan.set.isPending}
                onClick={() => plan.set.mutate({ id: order.id, done: false })}
              >
                {plan.text.reopen}
              </Button>
            </>
          ) : (
            <Button
              type="button"
              disabled={plan.set.isPending}
              onClick={() => plan.set.mutate({ id: order.id, done: true })}
            >
              {plan.text.markDone}
            </Button>
          )}
        </div>
      )}
      {(error || loadError) && <p className="text-red-600">{error || loadError?.message}</p>}

      {removing && (
        <ConfirmDialog
          title={t.payroll.removeTitle}
          message={`${formatMoney(removing.amount, removing.currency)} · ${formatDate(removing.paid_on)} — ${t.msg.cannotUndo}`}
          confirmLabel={t.action.delete}
          cancelLabel={t.action.cancel}
          danger
          busy={del.isPending}
          onConfirm={() =>
            del.mutate(removing.id, {
              onSuccess: () => setRemoving(null),
              onError: (err) => {
                setRemoving(null)
                setError(err.message)
              },
            })
          }
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  )
}
