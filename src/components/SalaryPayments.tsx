import { useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth'
import { useAddPayment, useDeletePayment, useEmployees, usePayments, useSetSalaryFinal } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { cn, formatDate, formatMoney, orderCosts, toIsoDate } from '@/lib/utils'
import { isDead, type Order, type SalaryPayment } from '@/types'
import { PaidWith } from './PaidWith'
import { Button, ConfirmDialog, Input } from './ui'

/** Salary handed out for one order. Managers record it; the assignee sees their own, read-only. */
export function SalaryPayments({ order }: { order: Order }) {
  const { isManager, effectiveUserId } = useAuth()
  const { data: payments = [], error: loadError } = usePayments()
  const { data: employees = [] } = useEmployees()
  const add = useAddPayment()
  const del = useDeletePayment()
  const setFinal = useSetSalaryFinal()
  const [closing, setClosing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [debtId, setDebtId] = useState('')
  const [date, setDate] = useState('')
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState<SalaryPayment | null>(null)

  const mine = order.assigned_to === effectiveUserId
  const rows = payments.filter(
    (p) => p.order_id === order.id && (isManager || p.employee_id === effectiveUserId),
  )
  const dead = isDead(order.status)
  const paidAll = rows.filter((p) => p.employee_id === order.assigned_to).reduce((s, p) => s + p.amount, 0)
  // a cancelled/problem order owes nothing more than the agreed (closed) salary or what was already paid
  const salary = dead ? (order.salary_final ?? paidAll) : orderCosts(order).salary
  if (!(isManager || mine) || (salary === 0 && rows.length === 0)) return null

  const paid = rows.filter((p) => p.employee_id === order.assigned_to).reduce((s, p) => s + p.amount, 0)
  const left = Math.max(0, salary - paid)
  const money = (v: number) => formatMoney(v, order.currency)
  const over = !dead && Number(amount) > left
  const closed = order.salary_final !== null
  const saveFinal = (value: number | null) => {
    setError('')
    setFinal.mutate(
      { id: order.id, amount: value },
      { onSettled: () => setClosing(false), onError: (err) => setError(err.message) },
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!order.assigned_to) return
    setError('')
    add.mutate(
      {
        order_id: order.id,
        employee_id: order.assigned_to,
        amount: Number(amount),
        currency: order.currency,
        note: note.trim(),
        paid_on: date,
        debt_id: debtId || null,
      },
      {
        onSuccess: () => {
          setAdding(false)
          setAmount('')
          setNote('')
        },
        onError: (err) => setError(err.message),
      },
    )
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm">
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{t.payroll.total}</span>
        <span className="font-medium">{money(salary)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{t.payroll.paid}</span>
        <span className="font-medium text-emerald-600">{money(paid)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{t.payroll.left}</span>
        <span className={cn('font-bold', left > 0 && 'text-amber-600')}>{money(left)}</span>
      </div>

      {isManager && closed && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>{t.payroll.closed(money((order.price * order.salary_percent) / 100))}</span>
          <Button type="button" variant="secondary" disabled={setFinal.isPending} onClick={() => saveFinal(null)}>
            {t.payroll.reopen}
          </Button>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="divide-y divide-slate-100 border-t border-slate-200">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 break-words">
                <div className="font-medium">{formatMoney(p.amount, p.currency)}</div>
                <div className="text-xs text-slate-500">
                  {formatDate(p.paid_on)} · {employees.find((e) => e.id === p.employee_id)?.full_name}
                  {p.debt_id && isManager && ` · ${t.debt.onDebt}`}
                  {p.note && ` · ${p.note}`}
                </div>
              </div>
              {isManager && (
                <Button type="button" variant="secondary" onClick={() => setRemoving(p)}>
                  {t.action.delete}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {isManager &&
        order.assigned_to &&
        (adding ? (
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
            <PaidWith currency={order.currency} value={debtId} onChange={setDebtId} />
            {over && <p className="text-xs text-amber-600">{t.payroll.over}</p>}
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
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setAmount('')
              setNote('')
              setDebtId('')
              setError('')
              setDate(toIsoDate(new Date()))
              setAdding(true)
            }}
          >
            {t.payroll.add}
          </Button>
        ))}
      {isManager && !adding && paid > 0 && left > 0.005 && (
        <Button type="button" variant="secondary" className="ml-2" onClick={() => setClosing(true)}>
          {t.payroll.close}
        </Button>
      )}
      {(error || loadError) && <p className="text-red-600">{error || loadError?.message}</p>}

      {closing && (
        <ConfirmDialog
          title={t.payroll.close}
          message={t.payroll.closeMessage(money(left))}
          confirmLabel={t.payroll.close}
          cancelLabel={t.action.cancel}
          busy={setFinal.isPending}
          onConfirm={() => saveFinal(Math.round(paid * 100) / 100)}
          onCancel={() => setClosing(false)}
        />
      )}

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
