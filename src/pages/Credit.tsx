import { useMemo, useState } from 'react'
import { DebtsSection } from '@/components/Debts'
import { LedgerHistory } from '@/components/LedgerHistory'
import { UpcomingPayments } from '@/components/Upcoming'
import { Select } from '@/components/ui'
import { buildLedger } from '@/lib/capital'
import { debtBalances } from '@/lib/debts'
import { useCapital, useDebtEntries, useDebts, useEmployees, useEntries, usePayments } from '@/lib/hooks'
import { t } from '@/lib/strings'

/** Cards, credit lines and loans: what is owed, what is left of each limit, and their own history. Managers only. */
export default function Credit() {
  const { data: entries = [] } = useEntries()
  const { data: payments = [] } = usePayments()
  const { data: capital = [] } = useCapital()
  const { data: employees = [] } = useEmployees()
  const { data: debts = [] } = useDebts()
  const { data: debtEntries = [] } = useDebtEntries()
  const [filter, setFilter] = useState('')

  const balances = useMemo(
    () => debtBalances(debts, debtEntries, entries, payments, capital),
    [debts, debtEntries, entries, payments, capital],
  )
  const rows = useMemo(
    () =>
      buildLedger(entries, payments, capital, employees, debtEntries, debts).filter(
        (r) => r.debtId && (!filter || r.debtId === filter),
      ),
    [entries, payments, capital, employees, debtEntries, debts, filter],
  )

  return (
    <div className="space-y-4">
      <DebtsSection balances={balances} heading={<h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.debt.title}</h1>} />
      <UpcomingPayments />
      {debts.length > 1 && (
        <Select aria-label={t.debt.title} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">{t.debt.allDebts}</option>
          {debts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      )}
      <LedgerHistory rows={rows} title={t.debt.history} empty={t.capital.empty} />
    </div>
  )
}
