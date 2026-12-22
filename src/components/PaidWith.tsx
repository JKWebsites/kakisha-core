import { useAuth } from '@/lib/auth'
import { useDebts } from '@/lib/hooks'
import { t } from '@/lib/strings'
import type { Currency } from '@/types'
import { Field, Select } from './ui'

/** Active debts in this currency that a payment can be charged to. Managers only. */
export const usePayableDebts = (currency: Currency) => {
  const { isManager } = useAuth()
  const { data: debts = [] } = useDebts()
  return isManager ? debts.filter((d) => d.active && d.currency === currency) : []
}

/**
 * "Paid with": own money (empty value) or one of the debts. Hidden when there is no debt in
 * this currency, so forms stay unchanged until a card or loan is added.
 */
export function PaidWith({
  currency,
  value,
  onChange,
  labelled = false,
}: {
  currency: Currency
  value: string
  onChange: (id: string) => void
  /** wrap in a Field with a visible label (dialogs); otherwise aria-label only */
  labelled?: boolean
}) {
  const options = usePayableDebts(currency)
  if (options.length === 0) return null
  const select = (
    <Select aria-label={t.debt.paidWith} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t.debt.ownMoney}</option>
      {options.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </Select>
  )
  return labelled ? <Field label={t.debt.paidWith}>{select}</Field> : select
}
