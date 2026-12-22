import { Plus } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { DebtsSection } from '@/components/Debts'
import { PaidWith } from '@/components/PaidWith'
import { CustomRange, PeriodSelect } from '@/components/PeriodPicker'
import { Button, Card, ConfirmDialog, Field, HintButton, Input, Modal, ModalFooter, Pager, Select } from '@/components/ui'
import { buildLedger, capitalSummary, type LedgerRow } from '@/lib/capital'
import { debtBalances } from '@/lib/debts'
import {
  useAddCapital,
  useCapital,
  useDebtEntries,
  useDebts,
  useDeleteCapital,
  useDeleteDebtEntry,
  useEmployees,
  useEntries,
  useOrders,
  usePayments,
} from '@/lib/hooks'
import { t } from '@/lib/strings'
import { usePaging } from '@/lib/usePaging'
import { usePeriod } from '@/lib/usePeriod'
import { cn, formatDate, formatMoney, toIsoDate } from '@/lib/utils'
import { CURRENCIES, type CapitalKind, type Currency } from '@/types'

const KINDS: CapitalKind[] = ['withdrawal', 'deposit', 'expense']

function AddDialog({ onClose }: { onClose: () => void }) {
  const add = useAddCapital()
  const [kind, setKind] = useState<CapitalKind>('withdrawal')
  const [category, setCategory] = useState('family')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<Currency>('GEL')
  const [date, setDate] = useState(toIsoDate(new Date()))
  const [note, setNote] = useState('')
  const [debtId, setDebtId] = useState('')
  const [error, setError] = useState('')
  const categories = Object.entries(t.capital.categories[kind])

  const pickKind = (k: CapitalKind) => {
    setKind(k)
    setDebtId('')
    setCategory(Object.keys(t.capital.categories[k])[0] ?? '')
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError('')
    add.mutate(
      {
        kind,
        category,
        amount: Number(amount),
        currency,
        entry_date: date,
        note: note.trim(),
        debt_id: kind === 'expense' && debtId ? debtId : null,
      },
      { onSuccess: onClose, onError: (err) => setError(err.message) },
    )
  }

  return (
    <Modal title={t.capital.addEntry} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={t.capital.type}>
          <Select value={kind} onChange={(e) => pickKind(e.target.value as CapitalKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t.capital.kind[k]}
              </option>
            ))}
          </Select>
        </Field>
        {categories.length > 0 && (
          <Field label={t.capital.category}>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <Field label={t.payroll.amount}>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              required
              autoFocus
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={t.field.currency}>
            <Select
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value as Currency)
                setDebtId('')
              }}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {kind === 'expense' && <PaidWith labelled currency={currency} value={debtId} onChange={setDebtId} />}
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

function rowTitle(r: LedgerRow) {
  if (r.source === 'debt') return `${t.debt.entryKind[r.kind] ?? r.kind} · ${r.ref}`
  if (r.source === 'capital') {
    const cat = t.capital.categories[r.kind]?.[r.ref]
    return cat ? `${t.capital.kind[r.kind as CapitalKind]} · ${cat}` : t.capital.kind[r.kind as CapitalKind]
  }
  return `${t.capital.entryKind[r.kind] ?? r.kind} · ${r.ref}`
}

export default function Capital() {
  const state = usePeriod()
  const { data: orders = [] } = useOrders()
  const { data: entries = [] } = useEntries()
  const { data: payments = [] } = usePayments()
  const { data: capital = [] } = useCapital()
  const { data: employees = [] } = useEmployees()
  const { data: debts = [] } = useDebts()
  const { data: debtEntries = [] } = useDebtEntries()
  const del = useDeleteCapital()
  const delDebt = useDeleteDebtEntry()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<{ kind: 'capital' | 'debt'; id: string } | null>(null)

  const ledger = useMemo(
    () => buildLedger(entries, payments, capital, employees, debtEntries, debts),
    [entries, payments, capital, employees, debtEntries, debts],
  )
  const balances = useMemo(
    () => debtBalances(debts, debtEntries, entries, payments, capital),
    [debts, debtEntries, entries, payments, capital],
  )
  const owedByCurrency = balances.map((b) => ({ currency: b.debt.currency, amount: b.owed }))
  const from = toIsoDate(state.range.start)
  const to = toIsoDate(state.range.end)
  const rows = capitalSummary(ledger, orders, entries, payments, employees, from, to, owedByCurrency)
  const showOwed = rows.some((x) => Math.abs(x.owed) > 0.005)
  const paging = usePaging(ledger, 20)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.capital.title}</h1>
        <Button onClick={() => setAdding(true)}>
          <Plus size={16} />
          {t.capital.addEntry}
        </Button>
      </div>

      {rows.length === 0 ? (
        <Card className="text-slate-500">{t.capital.empty}</Card>
      ) : (
        <div className={cn('grid grid-cols-1 gap-3', showOwed ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3')}>
          {(
            [
              { key: 'total', label: t.capital.inHand, hint: t.capital.inHandHint },
              { key: 'advances', label: t.capital.advances, hint: t.capital.advancesHint },
              ...(showOwed ? [{ key: 'owed', label: t.debt.owedCard, hint: t.debt.owedHint }] : []),
              { key: 'safe', label: t.capital.safe, hint: t.capital.safeHint },
            ] as { key: 'total' | 'advances' | 'owed' | 'safe'; label: string; hint: string }[]
          ).map(({ key, label, hint }) => (
            <Card key={key}>
              <div className="flex items-center gap-1 text-xs text-slate-500">
                <span className="[overflow-wrap:anywhere]">{label}</span>
                <HintButton text={hint} />
              </div>
              <div className="space-y-0.5">
                {rows.map((x) => (
                  <div
                    key={x.currency}
                    className={cn('text-xl font-bold break-words sm:text-2xl', x[key] < 0 && 'text-red-600')}
                  >
                    {formatMoney(x[key], x.currency)}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      <DebtsSection balances={balances} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t.capital.period}</h2>
        <PeriodSelect state={state} />
      </div>
      <CustomRange state={state} />
      {rows.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(
            [
              { key: 'income', label: t.capital.income, hint: t.capital.incomeHint },
              { key: 'outcome', label: t.capital.outcome, hint: t.capital.outcomeHint },
            ] as const
          ).map(({ key, label, hint }) => (
            <Card key={key}>
              <div className="flex items-center gap-1 text-xs text-slate-500">
                <span>{label}</span>
                {hint && <HintButton text={hint} />}
              </div>
              {rows.map((x) => (
                <div
                  key={x.currency}
                  className={cn('text-xl font-bold break-words', x[key] < 0 && 'text-red-600')}
                >
                  {formatMoney(x[key], x.currency)}
                </div>
              ))}
            </Card>
          ))}
        </div>
      )}

      {/* page changes scroll to this block, so the title stays above the rows */}
      <div ref={paging.listRef} className="scroll-below-status [overflow-anchor:none]">
      <h2 className="mb-2 font-semibold">{t.capital.history}</h2>
      {ledger.length === 0 ? (
        <p className="text-slate-500">{t.capital.empty}</p>
      ) : (
        <>
        <Card key={paging.page} className="anim-fade-up divide-y divide-slate-100 p-0">
          {paging.items.map((r) => (
            <div key={r.key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <div className="font-medium break-words">{rowTitle(r)}</div>
                <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">
                  {formatDate(r.date)} · {t.capital.source[r.source]}
                  {r.noCash && r.debtName && r.source !== 'debt' && ` · ${t.debt.onDebt}: ${r.debtName}`}
                  {r.note && ` · ${r.note}`}
                </div>
              </div>
              <div
                className={cn(
                  'shrink-0 font-semibold',
                  r.noCash ? 'text-slate-400' : r.amount < 0 ? 'text-red-600' : 'text-emerald-600',
                )}
              >
                {r.amount > 0 && !r.noCash && '+'}
                {formatMoney(r.amount, r.currency)}
              </div>
              {(r.capitalId || r.debtEntryId) && (
                <Button
                  variant="ghost"
                  onClick={() =>
                    setRemoving(
                      r.capitalId ? { kind: 'capital', id: r.capitalId } : { kind: 'debt', id: r.debtEntryId as string },
                    )
                  }
                >
                  {t.action.delete}
                </Button>
              )}
            </div>
          ))}
        </Card>
        <Pager page={paging.page} pages={paging.pages} onChange={paging.setPage} />
        </>
      )}
      </div>

      {adding && <AddDialog onClose={() => setAdding(false)} />}
      {removing && (
        <ConfirmDialog
          title={t.capital.confirmDelete}
          message=""
          confirmLabel={t.action.delete}
          cancelLabel={t.action.cancel}
          danger
          busy={del.isPending || delDebt.isPending}
          onConfirm={() =>
            (removing.kind === 'capital' ? del : delDebt).mutate(removing.id, { onSettled: () => setRemoving(null) })
          }
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  )
}
