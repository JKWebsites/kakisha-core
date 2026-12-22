import type { CapitalEntry, Debt, DebtEntry, OrderEntry, SalaryPayment } from '@/types'

export interface DebtBalance {
  debt: Debt
  owed: number
  /** limit minus owed; null when the debt has no limit */
  available: number | null
}

/**
 * Owed = draws + opening balance + entries paid with this debt - repayments.
 * Fees are a cash cost and do not change what is owed.
 */
export function debtBalances(
  debts: Debt[],
  debtEntries: DebtEntry[],
  entries: OrderEntry[],
  payments: SalaryPayment[],
  capital: CapitalEntry[],
): DebtBalance[] {
  return debts.map((debt) => {
    const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0)
    const mine = debtEntries.filter((e) => e.debt_id === debt.id)
    const owed =
      sum(mine.filter((e) => e.kind === 'draw' || e.kind === 'opening')) -
      sum(mine.filter((e) => e.kind === 'repayment')) +
      sum(entries.filter((e) => e.debt_id === debt.id)) +
      sum(payments.filter((p) => p.debt_id === debt.id)) +
      sum(capital.filter((c) => c.debt_id === debt.id))
    return { debt, owed, available: debt.credit_limit === null ? null : debt.credit_limit - owed }
  })
}
