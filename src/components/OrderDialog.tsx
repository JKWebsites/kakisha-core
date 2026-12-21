import { useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '@/lib/auth'
import { useDeleteOrder, useEmployees, useEntries, useOrders, useSaveOrder } from '@/lib/hooks'
import { t } from '@/lib/strings'
import {
  cn,
  deadlineInfo,
  formatDate,
  formatMoney,
  formatTimestamp,
  orderCosts,
  percentFor,
  timeConsumed,
  toIsoDate,
} from '@/lib/utils'
import {
  BOARD_STATUSES,
  CURRENCIES,
  STATUSES,
  isDead,
  type Currency,
  type Order,
  type OrderInput,
  type Status,
} from '@/types'
import { StatusBadge } from './OrderCard'
import { useBackLayer } from '@/lib/backLayer'
import { OrderEntries } from './OrderEntries'
import { RefundBuyout } from './RefundBuyout'
import { SalaryPayments } from './SalaryPayments'
import { Button, ConfirmDialog, Field, Input, Modal, ModalFooter, NumberInput, Select, Textarea } from './ui'

const empty: OrderInput = {
  name: '',
  customer_name: '',
  description: '',
  price: 0,
  expenses: 0,
  salary_percent: 0,
  refund_due: 0,
  started_at: null,
  currency: 'GEL',
  deadline: null,
  status: 'backlog',
  assigned_to: null,
  notes: '',
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm break-words whitespace-pre-wrap">{children || '—'}</dd>
    </div>
  )
}

/** Price, consumables, salary (percent agreements only), total expenses and profit. */
function CostBreakdown({
  price,
  paid,
  expenses,
  currency,
  salaryPercent,
  salaryFinal,
}: {
  price: number
  paid: number
  expenses: number
  currency: Currency
  salaryPercent: number
  salaryFinal: number | null
}) {
  const c = orderCosts({ price, expenses, salary_percent: salaryPercent, salary_final: salaryFinal })
  const money = (v: number) => formatMoney(v, currency)
  return (
    <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm">
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{t.field.price}</span>
        <span className="font-medium">{money(price)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{t.field.paid}</span>
        <span className="font-medium text-emerald-600">{money(paid)}</span>
      </div>
      <div className="flex justify-between gap-3 border-b border-slate-200 pb-2">
        <span className="text-slate-500">{t.field.remaining}</span>
        <span className={cn('font-medium', price > paid && 'text-amber-600')}>{money(Math.max(0, price - paid))}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{t.field.expenses}</span>
        <span className="font-medium">{money(c.consumables)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">
          {t.field.salaryExpense}
          {c.percent > 0 && ` (${c.percent}%)`}
        </span>
        <span className="font-medium">{money(c.salary)}</span>
      </div>
      <div className="flex justify-between gap-3 border-t border-slate-200 pt-2">
        <span className="text-slate-500">{t.field.totalExpenses}</span>
        <span className="font-semibold">{money(c.total)}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{t.field.profit}</span>
        <span className={cn('text-base font-bold', c.profit < 0 ? 'text-red-600' : 'text-emerald-600')}>
          {money(c.profit)}
        </span>
      </div>
    </div>
  )
}

/**
 * Opens read-only; "რედაქტირება" switches to the form. New orders open straight in the form.
 * Managers edit everything. Specialists may only change status and notes.
 */
export function OrderDialog({
  order,
  onClose,
}: {
  order: Order | null
  onClose: () => void
}) {
  const { isManager } = useAuth()
  const { data: employees = [] } = useEmployees()
  const save = useSaveOrder()
  const del = useDeleteOrder()
  const [editing, setEditing] = useState(!order)
  const [form, setForm] = useState<OrderInput>(order ? { ...order } : empty)
  const [error, setError] = useState('')
  // work start (a date): new orders start today; old orders can be given their real start
  const [startDate, setStartDate] = useState(
    order ? (order.started_at ? toIsoDate(new Date(order.started_at)) : '') : toIsoDate(new Date()),
  )
  // end date of a finished order: automatic, but a manager may correct it
  const [endDate, setEndDate] = useState(order?.shipped_at ? toIsoDate(new Date(order.shipped_at)) : '')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // live sum: the `order` prop is a snapshot taken when the dialog opened
  const { data: entries = [] } = useEntries()
  const received = entries
    .filter((x) => x.order_id === order?.id && x.kind === 'income')
    .reduce((s, x) => s + x.amount, 0)

  const { data: orders = [] } = useOrders()
  const live = orders.find((o) => o.id === order?.id) ?? order

  const set = <K extends keyof OrderInput>(key: K, value: OrderInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }))
  const lock = !isManager

  // The percent is locked in when an order is created or (re)assigned, using the assignee's
  // agreement at that moment. Editing anything else keeps the locked value.
  const assigneeChanged = !order || form.assigned_to !== order.assigned_to
  const lockedPercent = assigneeChanged
    ? percentFor(employees.find((e) => e.id === form.assigned_to))
    : (order?.salary_percent ?? 0)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input: OrderInput = {
      name: form.name,
      customer_name: form.customer_name,
      description: form.description,
      price: form.price,
      expenses: form.expenses,
      refund_due: form.refund_due,
      salary_percent: lockedPercent,
      currency: form.currency,
      deadline: form.deadline,
      status: form.status,
      assigned_to: form.assigned_to,
      notes: form.notes,
      // untouched dates keep the exact stored time; specialists never change it
      started_at: !isManager
        ? (order?.started_at ?? null)
        : !startDate
          ? null
          : order?.started_at && toIsoDate(new Date(order.started_at)) === startDate
            ? order.started_at
            : new Date(startDate + 'T00:00:00').toISOString(),
      // only an edited end date is sent; otherwise it stays automatic
      shipped_at:
        isManager && form.status === 'shipped' && endDate && endDate !== (order?.shipped_at ? toIsoDate(new Date(order.shipped_at)) : '')
          ? new Date(endDate + 'T12:00:00').toISOString()
          : undefined,
    }
    save.mutate(
      { input, id: order?.id },
      { onSuccess: onClose, onError: (err) => setError(err.message) },
    )
  }

  const remove = () => {
    if (!order) return
    del.mutate(order.id, {
      onSuccess: onClose,
      onError: (err) => {
        setConfirmingDelete(false)
        setError(err.message)
      },
    })
  }

  /** Back from the edit form: discard changes and return to the read-only view. */
  const backToView = () => {
    if (!order) return onClose()
    setForm({ ...order })
    setStartDate(order.started_at ? toIsoDate(new Date(order.started_at)) : '')
    setEndDate(order.shipped_at ? toIsoDate(new Date(order.shipped_at)) : '')
    setError('')
    setEditing(false)
  }

  // phone back button: from the edit form, step back to the read-only view first
  useBackLayer(!!order && editing, backToView)

  if (order && !editing) {
    const dl = deadlineInfo(order.deadline, order.status)
    const assignee = employees.find((e) => e.id === order.assigned_to)?.full_name
    return (
      <Modal title={order.name} onClose={onClose}>
        <dl className="space-y-3">
          <Row label={t.field.orderNo}>
            <span className="font-mono">{order.id}</span>
          </Row>
          <Row label={t.field.customer}>{order.customer_name}</Row>
          <Row label={t.field.description}>{order.description}</Row>
          {isManager && !isDead(order.status) && (
            <CostBreakdown
              price={order.price}
              paid={received}
              expenses={order.expenses}
              currency={order.currency}
              salaryPercent={order.salary_percent}
              salaryFinal={live?.salary_final ?? null}
            />
          )}
          {isManager && (
            <>
              <OrderEntries order={live ?? order} kind="income" />
              <OrderEntries order={live ?? order} kind="material" />
            </>
          )}
          {isManager && isDead(order.status) && <RefundBuyout order={live ?? order} />}
          <SalaryPayments order={live ?? order} />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3">
            {order.started_at && (
              <Row label={t.field.startDate}>{formatDate(toIsoDate(new Date(order.started_at)))}</Row>
            )}
            <Row label={t.field.deadline}>
              {order.deadline && (
                <>
                  {formatDate(order.deadline)}
                  {order.status !== 'shipped' && !isDead(order.status) && <span className={cn('block text-xs', dl.tone)}>{dl.label}</span>}
                </>
              )}
            </Row>
            <Row label={t.field.status}>
              <StatusBadge status={order.status} />
            </Row>
          </div>
          {order.status === 'shipped' && order.shipped_at && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3">
              <Row label={t.field.endDate}>{formatTimestamp(order.shipped_at)}</Row>
              <Row label={t.field.timeConsumed}>{timeConsumed(order.started_at, order.shipped_at)}</Row>
            </div>
          )}
          <Row label={t.field.assignee}>{assignee ?? t.msg.unassigned}</Row>
          <Row label={t.field.notes}>{order.notes}</Row>
        </dl>

        <ModalFooter pinned={false} className="mt-3 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t.action.cancel}
          </Button>
          {(isManager || order.assigned_to !== null) && (
            <Button type="button" onClick={() => setEditing(true)}>
              {t.action.edit}
            </Button>
          )}
        </ModalFooter>
      </Modal>
    )
  }

  return (
    <Modal title={order ? order.name : t.action.newOrder} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {order && (
          <p className="text-sm text-slate-500">
            {t.field.orderNo}: <span className="font-mono">{order.id}</span>
          </p>
        )}
        <Field label={t.field.name}>
          <Input required disabled={lock} value={form.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label={t.field.customer}>
          <Input required disabled={lock} value={form.customer_name} onChange={(e) => set('customer_name', e.target.value)} />
        </Field>
        <Field label={t.field.description}>
          <Textarea disabled={lock} value={form.description} onChange={(e) => set('description', e.target.value)} />
        </Field>

        {isManager && (
          <>
            <div className="flex flex-wrap gap-3">
              <div className="min-w-[8rem] flex-[2]">
                <Field label={t.field.price}>
                  <NumberInput
                    min={0}
                    step="0.01"
                    value={form.price}
                    onValue={(v) => set('price', v)}
                  />
                </Field>
              </div>
              <div className="min-w-[6rem] flex-1">
                <Field label={t.field.currency}>
                  <Select value={form.currency} onChange={(e) => set('currency', e.target.value as Currency)}>
                    {CURRENCIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
            <Field label={t.field.expenses}>
              <NumberInput
                min={0}
                step="0.01"
                value={form.expenses}
                onValue={(v) => set('expenses', v)}
              />
            </Field>
            <CostBreakdown
              price={form.price}
              paid={received}
              expenses={form.expenses}
              currency={form.currency}
              salaryPercent={lockedPercent}
              salaryFinal={assigneeChanged ? null : (live?.salary_final ?? null)}
            />
          </>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {isManager && (
            <Field label={t.field.startDate}>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
          )}
          <Field label={t.field.deadline}>
            <Input type="date" disabled={lock} value={form.deadline ?? ''} onChange={(e) => set('deadline', e.target.value || null)} />
          </Field>
          <Field label={t.field.status}>
            <Select value={form.status} onChange={(e) => set('status', e.target.value as Status)}>
              {(isManager ? STATUSES : BOARD_STATUSES).map((s) => (
                <option key={s} value={s}>
                  {t.status[s]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {isDead(form.status) && <p className="text-xs text-amber-600">{t.entry.dead.cancelWarn}</p>}
        {isManager && isDead(form.status) && (
          <Field label={t.entry.refund.planned}>
            <NumberInput min={0} step="0.01" value={form.refund_due} onValue={(v) => set('refund_due', v)} />
          </Field>
        )}

        {isManager && form.status === 'shipped' && (
          <Field label={t.field.endDate}>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        )}

        <Field label={t.field.assignee}>
          <Select disabled={lock} value={form.assigned_to ?? ''} onChange={(e) => set('assigned_to', e.target.value || null)}>
            <option value="">{t.msg.unassigned}</option>
            {employees
              .filter((emp) => emp.role !== 'developer' && (emp.active || emp.id === form.assigned_to))
              .map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name}
                </option>
              ))}
          </Select>
        </Field>

        <Field label={t.field.notes}>
          <Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <ModalFooter className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {order && isManager && (
              <Button type="button" variant="danger" onClick={() => setConfirmingDelete(true)}>
                {t.action.delete}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={backToView}>
              {t.action.cancel}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t.action.save}
            </Button>
          </div>
        </ModalFooter>
      </form>

      {confirmingDelete && order && (
        <ConfirmDialog
          title={t.msg.confirmDeleteTitle}
          message={`${t.msg.confirmDelete} „${order.name}“ — ${t.msg.cannotUndo}`}
          confirmLabel={t.action.delete}
          cancelLabel={t.action.cancel}
          danger
          busy={del.isPending}
          onConfirm={remove}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </Modal>
  )
}
