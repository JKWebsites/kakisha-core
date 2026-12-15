import { useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth'
import { useDeleteOrder, useEmployees, useSaveOrder } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { CURRENCIES, STATUSES, type Currency, type Order, type OrderInput, type Status } from '@/types'
import { Button, Field, Input, Modal, Select, Textarea } from './ui'

const empty: OrderInput = {
  name: '',
  customer_name: '',
  description: '',
  price: 0,
  currency: 'GEL',
  deadline: null,
  status: 'backlog',
  assigned_to: null,
  notes: '',
}

/** Managers edit everything. Specialists may only change status and notes. */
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
  const [form, setForm] = useState<OrderInput>(order ? { ...order } : empty)
  const [error, setError] = useState('')

  const set = <K extends keyof OrderInput>(key: K, value: OrderInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }))
  const lock = !isManager

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input: OrderInput = {
      name: form.name,
      customer_name: form.customer_name,
      description: form.description,
      price: form.price,
      currency: form.currency,
      deadline: form.deadline,
      status: form.status,
      assigned_to: form.assigned_to,
      notes: form.notes,
    }
    save.mutate(
      { input, id: order?.id },
      { onSuccess: onClose, onError: (err) => setError(err.message) },
    )
  }

  const remove = () => {
    if (!order || !window.confirm(t.msg.confirmDelete)) return
    del.mutate(order.id, { onSuccess: onClose, onError: (err) => setError(err.message) })
  }

  return (
    <Modal title={order ? order.name : t.action.newOrder} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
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
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <Field label={t.field.price}>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={form.price}
                  onChange={(e) => set('price', Number(e.target.value))}
                />
              </Field>
            </div>
            <Field label={t.field.currency}>
              <Select value={form.currency} onChange={(e) => set('currency', e.target.value as Currency)}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t.field.deadline}>
            <Input type="date" disabled={lock} value={form.deadline ?? ''} onChange={(e) => set('deadline', e.target.value || null)} />
          </Field>
          <Field label={t.field.status}>
            <Select value={form.status} onChange={(e) => set('status', e.target.value as Status)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t.status[s]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label={t.field.assignee}>
          <Select disabled={lock} value={form.assigned_to ?? ''} onChange={(e) => set('assigned_to', e.target.value || null)}>
            <option value="">{t.msg.unassigned}</option>
            {employees
              .filter((emp) => emp.role !== 'developer')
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

        <div className="flex items-center justify-between gap-2 pt-2">
          <div>
            {order && isManager && (
              <Button type="button" variant="danger" onClick={remove} disabled={del.isPending}>
                {t.action.delete}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t.action.cancel}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t.action.save}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
