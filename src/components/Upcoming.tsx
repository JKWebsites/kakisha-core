import { Link } from 'react-router-dom'
import { useMemo, useState, type FormEvent } from 'react'
import { upcomingDue, type DueItem } from '@/lib/due'
import { useDebtSchedule, useDebts, usePayDue, useSkipDue } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { cn, formatDate, formatMoney, toIsoDate } from '@/lib/utils'
import type { Currency, Debt } from '@/types'
import { Button, Card, ConfirmDialog, Field, HintButton, Input, Modal, ModalFooter } from './ui'

/** Pending payments of all active debts (planned and repeating), oldest first. */
export function useUpcoming() {
  const { data: debts = [] } = useDebts()
  const { data: schedule = [] } = useDebtSchedule()
  const today = toIsoDate(new Date())
  const items = useMemo(() => upcomingDue(debts, schedule, today), [debts, schedule, today])
  return { items, debts, today }
}

function PayDialog({ item, debt, onClose }: { item: DueItem; debt: Debt; onClose: () => void }) {
  const pay = usePayDue()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(toIsoDate(new Date()))
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    pay.mutate(
      { item, amount: Number(amount), entry_date: date, note: note.trim() },
      { onSuccess: onClose, onError: (err) => setError(err.message) },
    )
  }

  return (
    <Modal title={`${t.due.payTitle} · ${debt.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-600">
          {t.debt.entryKind[item.kind]} · {formatDate(item.date)}
          {item.amount !== null && ` · ${t.due.planned}: ${formatMoney(item.amount, debt.currency)}`}
        </p>
        <Field label={`${t.payroll.amount} (${debt.currency})`}>
          <Input type="number" min="0.01" step="0.01" required autoFocus placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label={t.entry.date}>
          <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t.payroll.note}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <ModalFooter className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t.action.cancel}
          </Button>
          <Button type="submit" disabled={pay.isPending}>
            {t.action.save}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

const daysBetween = (from: string, to: string) =>
  Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000)

export function UpcomingPayments() {
  const { items: all, debts, today } = useUpcoming()
  // one row per card or loan: its closest pending payment (all is sorted by date)
  const items = all.filter((it, i) => all.findIndex((x) => x.debtId === it.debtId) === i)
  const skip = useSkipDue()
  const [paying, setPaying] = useState<DueItem | null>(null)
  const [skipping, setSkipping] = useState<DueItem | null>(null)
  const debtOf = (id: string) => debts.find((d) => d.id === id)
  const payingDebt = paying && debtOf(paying.debtId)

  return (
    <div className="space-y-2">
      <h2 className="font-semibold">{t.due.title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{t.due.empty}</p>
      ) : (
        <Card className="divide-y divide-slate-100 p-0">
          {items.map((it) => {
            const debt = debtOf(it.debtId)
            if (!debt) return null
            const days = daysBetween(today, it.date)
            const badge =
              days < 0
                ? { text: t.due.overdue, cls: 'bg-red-100 text-red-700' }
                : days === 0
                  ? { text: t.due.today, cls: 'bg-amber-100 text-amber-700' }
                  : days <= 7
                    ? { text: t.due.inDays(days), cls: 'bg-amber-100 text-amber-700' }
                    : { text: t.due.inDays(days), cls: 'bg-slate-100 text-slate-600' }
            return (
              <div key={it.key} className="space-y-2 px-4 py-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium [overflow-wrap:anywhere]">
                      {formatDate(it.date)} · {debt.name}
                    </div>
                    <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">
                      {t.debt.entryKind[it.kind]}
                      {it.recurring && ` · ${t.due.repeating}`}
                      {it.note && ` · ${it.note}`}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={cn('font-semibold', it.amount === null && 'text-xs font-normal text-slate-500')}>
                      {it.amount === null ? t.due.noAmount : formatMoney(it.amount, debt.currency)}
                    </div>
                    <span className={cn('mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium', badge.cls)}>
                      {badge.text}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={() => setPaying(it)}>{t.due.paid}</Button>
                  <Button variant="secondary" onClick={() => setSkipping(it)}>
                    {t.due.skip}
                  </Button>
                </div>
              </div>
            )
          })}
        </Card>
      )}
      {paying && payingDebt && <PayDialog item={paying} debt={payingDebt} onClose={() => setPaying(null)} />}
      {skipping && (
        <ConfirmDialog
          title={t.due.skipTitle}
          message={t.due.skipHint}
          confirmLabel={t.due.skip}
          cancelLabel={t.action.cancel}
          busy={skip.isPending}
          onConfirm={() => skip.mutate(skipping, { onSettled: () => setSkipping(null) })}
          onCancel={() => setSkipping(null)}
        />
      )}
    </div>
  )
}

/** Capital page: what falls due in the next 30 days (and what is overdue), per currency. */
export function DueSummary() {
  const { items, debts, today } = useUpcoming()
  const limit = toIsoDate(new Date(Date.now() + 30 * 86_400_000))
  const soon = items.filter((i) => i.date <= limit)
  if (soon.length === 0) return null
  const byCurrency = new Map<string, { known: number; unknown: number }>()
  for (const it of soon) {
    const c = debts.find((d) => d.id === it.debtId)?.currency
    if (!c) continue
    const cur = byCurrency.get(c) ?? { known: 0, unknown: 0 }
    if (it.amount === null) cur.unknown++
    else cur.known += it.amount
    byCurrency.set(c, cur)
  }
  const overdue = soon.some((i) => i.date < today)
  return (
    <Card className={cn(overdue && 'ring-red-300')}>
      <div className="flex items-center gap-1 text-xs text-slate-500">
        <span>{t.due.capitalTitle}</span>
        <HintButton text={t.due.capitalHint} />
      </div>
      <div className="mt-1 space-y-0.5">
        {[...byCurrency.entries()].map(([c, v]) => (
          <div key={c} className="text-lg font-bold break-words">
            {formatMoney(v.known, c as Currency)}
            {v.unknown > 0 && <span className="ml-2 text-xs font-normal text-slate-500">{t.due.unknown(v.unknown)}</span>}
          </div>
        ))}
      </div>
      <Link to="/credit" className="mt-2 inline-block text-xs font-medium text-indigo-600">
        {t.due.title} →
      </Link>
    </Card>
  )
}
