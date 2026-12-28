import { Pencil, Plus } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { addMonths } from '@/lib/due'
import { useAddDebtEntry, useAddSchedule, useSaveDebt } from '@/lib/hooks'
import type { DebtBalance } from '@/lib/debts'
import { t } from '@/lib/strings'
import { cn, formatMoney, toIsoDate } from '@/lib/utils'
import { CURRENCIES, type Currency, type Debt, type DebtEntryKind, type DebtKind, type DueKind } from '@/types'
import { Button, Card, Field, Input, Modal, ModalFooter, Select } from './ui'

const KINDS: DebtKind[] = ['card', 'credit_line', 'loan', 'other']
const ENTRY_KINDS: DebtEntryKind[] = ['draw', 'repayment', 'fee', 'opening']
const DUE_KINDS: DueKind[] = ['repayment', 'fee']

function DebtDialog({ debt, onClose }: { debt?: Debt; onClose: () => void }) {
  const save = useSaveDebt()
  const [name, setName] = useState(debt?.name ?? '')
  const [kind, setKind] = useState<DebtKind>(debt?.kind ?? 'card')
  const [currency, setCurrency] = useState<Currency>(debt?.currency ?? 'GEL')
  const [limit, setLimit] = useState(debt?.credit_limit ? String(debt.credit_limit) : '')
  const [loanAmount, setLoanAmount] = useState('')
  const [loanDate, setLoanDate] = useState(toIsoDate(new Date()))
  const [active, setActive] = useState(debt?.active ?? true)
  const [dueDay, setDueDay] = useState(debt?.due_day ? String(debt.due_day) : '')
  const [dueAmount, setDueAmount] = useState(debt?.due_amount ? String(debt.due_amount) : '')
  const [dueKind, setDueKind] = useState<DueKind>(debt?.due_kind ?? 'repayment')
  const [dueNote, setDueNote] = useState(debt?.due_note ?? '')
  const [error, setError] = useState('')
  // a loan has no limit: its amount is drawn at once. Older loans that carry a limit keep it.
  const newLoan = !debt && kind === 'loan'
  const showLimit = kind !== 'loan' || !!debt?.credit_limit

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    save.mutate(
      {
        input: {
          name: name.trim(),
          kind,
          currency,
          credit_limit: showLimit && limit ? Number(limit) : null,
          active,
          due_day: dueDay ? Number(dueDay) : null,
          due_amount: dueDay && dueAmount ? Number(dueAmount) : null,
          due_kind: dueKind,
          // a new or changed day starts counting from today
          due_from: !dueDay ? null : debt?.due_day === Number(dueDay) && debt.due_from ? debt.due_from : toIsoDate(new Date()),
          due_note: dueNote.trim(),
        },
        id: debt?.id,
        draw: newLoan && loanAmount ? { amount: Number(loanAmount), entry_date: loanDate } : undefined,
      },
      { onSuccess: onClose, onError: (err) => setError(err.message) },
    )
  }

  return (
    <Modal title={debt ? t.debt.edit : t.debt.add} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={t.debt.name}>
          <Input required autoFocus placeholder={t.debt.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t.debt.kindLabel}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as DebtKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t.debt.kind[k]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-[6rem_1fr] gap-2">
          <Field label={t.field.currency}>
            <Select disabled={!!debt} value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          {showLimit && (
            <Field label={t.debt.limit}>
              <Input type="number" min="0.01" step="0.01" required={!debt} placeholder="0" value={limit} onChange={(e) => setLimit(e.target.value)} />
            </Field>
          )}
          {newLoan && (
            <Field label={t.debt.loanAmount}>
              <Input type="number" min="0.01" step="0.01" placeholder="0" value={loanAmount} onChange={(e) => setLoanAmount(e.target.value)} />
            </Field>
          )}
        </div>
        {newLoan && loanAmount && (
          <Field label={t.debt.loanDate}>
            <Input type="date" required value={loanDate} onChange={(e) => setLoanDate(e.target.value)} />
          </Field>
        )}
        {!debt && <p className="text-xs text-slate-500">{newLoan ? t.debt.loanHint : t.debt.limitHint}</p>}
        <div className="space-y-3 rounded-xl border border-slate-200 p-3">
          <div className="text-sm font-medium">{t.debt.rule}</div>
          <p className="text-xs text-slate-500">{t.debt.ruleHint}</p>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t.debt.ruleDay}>
              <Input type="number" min="1" max="31" step="1" placeholder="25" value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
            </Field>
            <Field label={t.debt.ruleKind}>
              <Select value={dueKind} onChange={(e) => setDueKind(e.target.value as DueKind)}>
                {DUE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t.debt.entryKind[k]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {dueDay && (
            <>
              <Field label={t.debt.ruleAmount}>
                <Input type="number" min="0.01" step="0.01" placeholder="0" value={dueAmount} onChange={(e) => setDueAmount(e.target.value)} />
              </Field>
              <Field label={t.debt.ruleNote}>
                <Input value={dueNote} onChange={(e) => setDueNote(e.target.value)} />
              </Field>
            </>
          )}
        </div>
        {debt && (
          <Field label={t.debt.status}>
            <Select value={active ? '1' : '0'} onChange={(e) => setActive(e.target.value === '1')}>
              <option value="1">{t.debt.active}</option>
              <option value="0">{t.debt.closed}</option>
            </Select>
          </Field>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <ModalFooter className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t.action.cancel}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {t.action.save}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

function DebtEntryDialog({ balance, onClose }: { balance: DebtBalance; onClose: () => void }) {
  const { debt, available } = balance
  const add = useAddDebtEntry()
  const [kind, setKind] = useState<DebtEntryKind>('draw')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(toIsoDate(new Date()))
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const overLimit = kind === 'draw' && available !== null && Number(amount) > available + 0.005

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (overLimit) return setError(t.debt.overLimit(formatMoney(Math.max(0, available ?? 0), debt.currency)))
    add.mutate(
      { debt_id: debt.id, kind, amount: Number(amount), entry_date: date, note: note.trim() },
      { onSuccess: onClose, onError: (err) => setError(err.message) },
    )
  }

  return (
    <Modal title={`${t.debt.entryTitle} · ${debt.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={t.capital.type}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as DebtEntryKind)}>
            {ENTRY_KINDS.map((k) => (
              <option key={k} value={k}>
                {t.debt.entryKind[k]}
              </option>
            ))}
          </Select>
        </Field>
        <p className="text-xs text-slate-500">
          {t.debt.entryHint[kind]}
          {kind === 'draw' && available !== null && ` ${t.debt.available}: ${formatMoney(available, debt.currency)}.`}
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
          <Button type="submit" disabled={add.isPending}>
            {t.action.save}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

/** One-off planned payment with an amount; "months" repeats it monthly, e.g. 12 equal installments. */
function PlanDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const add = useAddSchedule()
  const [kind, setKind] = useState<DueKind>('repayment')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(toIsoDate(new Date()))
  const [months, setMonths] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const n = Math.min(60, Math.max(1, Math.floor(Number(months) || 1)))
    const rows = Array.from({ length: n }, (_, i) => ({
      debt_id: debt.id,
      due_date: addMonths(date, i),
      amount: Number(amount),
      kind,
      note: note.trim(),
      recurring: false,
      skipped: false,
      entry_id: null,
    }))
    add.mutate(rows, { onSuccess: onClose, onError: (err) => setError(err.message) })
  }

  return (
    <Modal title={`${t.due.planTitle} · ${debt.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={t.debt.ruleKind}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as DueKind)}>
            {DUE_KINDS.map((k) => (
              <option key={k} value={k}>
                {t.debt.entryKind[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={`${t.payroll.amount} (${debt.currency})`}>
          <Input type="number" min="0.01" step="0.01" required autoFocus placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label={t.due.date}>
          <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t.due.times}>
          <Input type="number" min="1" max="60" step="1" placeholder="1" value={months} onChange={(e) => setMonths(e.target.value)} />
        </Field>
        <Field label={t.payroll.note}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <ModalFooter className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t.action.cancel}
          </Button>
          <Button type="submit" disabled={add.isPending}>
            {t.action.save}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

/** Cards, credit lines and loans with what is owed on each. Closed debts show only while money is owed. */
export function DebtsSection({ balances, heading }: { balances: DebtBalance[]; heading: ReactNode }) {
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Debt | null>(null)
  const [entryFor, setEntryFor] = useState<DebtBalance | null>(null)
  const [planFor, setPlanFor] = useState<Debt | null>(null)
  const shown = balances.filter((b) => b.debt.active || Math.abs(b.owed) > 0.005)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {heading}
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <Plus size={16} />
          {t.debt.add}
        </Button>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-slate-500">{t.debt.empty}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {shown.map(({ debt, owed, available }) => (
            <Card key={debt.id} className={cn(!debt.active && 'opacity-60')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium [overflow-wrap:anywhere]">{debt.name}</div>
                  <div className="text-xs text-slate-500">
                    {t.debt.kind[debt.kind]}
                    {!debt.active && ` · ${t.debt.closed}`}
                  </div>
                </div>
                <Button variant="ghost" aria-label={t.debt.edit} onClick={() => setEditing(debt)}>
                  <Pencil size={16} />
                </Button>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-xs text-slate-500">{t.debt.owed}</span>
                <span className={cn('text-xl font-bold', owed > 0.005 && 'text-red-600')}>{formatMoney(owed, debt.currency)}</span>
              </div>
              {debt.credit_limit !== null && available !== null && (
                <div className="mt-1 flex items-baseline justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {t.debt.available} ({t.debt.limitShort} {formatMoney(debt.credit_limit, debt.currency)})
                  </span>
                  <span className={cn('font-medium', available < 0 ? 'text-red-600' : 'text-emerald-600')}>
                    {formatMoney(available, debt.currency)}
                  </span>
                </div>
              )}
              {debt.due_day && (
                <div className="mt-1 text-xs text-slate-500">
                  {t.due.repeating}: {debt.due_day}
                  {debt.due_amount ? ` · ${formatMoney(debt.due_amount, debt.currency)}` : ''}
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2">
                {debt.active && debt.kind !== 'loan' && debt.credit_limit !== null && (
                  <Button className="col-span-2" onClick={() => setEntryFor({ debt, owed, available })}>
                    {t.debt.drawLimit}
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setEntryFor({ debt, owed, available })}>
                  {t.debt.entry}
                </Button>
                <Button variant="secondary" onClick={() => setPlanFor(debt)}>
                  {t.due.plan}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {adding && <DebtDialog onClose={() => setAdding(false)} />}
      {editing && <DebtDialog debt={editing} onClose={() => setEditing(null)} />}
      {entryFor && <DebtEntryDialog balance={entryFor} onClose={() => setEntryFor(null)} />}
      {planFor && <PlanDialog debt={planFor} onClose={() => setPlanFor(null)} />}
    </div>
  )
}
