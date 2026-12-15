import { t } from '@/lib/strings'
import { PERIOD_CHOICES, type PeriodChoice, type PeriodState } from '@/lib/usePeriod'
import { Field, Input, Select } from './ui'

export function PeriodSelect({ state }: { state: PeriodState }) {
  return (
    <Select
      className="w-56 max-w-full"
      aria-label={t.analytics.period}
      value={state.period}
      onChange={(e) => state.setPeriod(e.target.value as PeriodChoice)}
    >
      {PERIOD_CHOICES.map((p) => (
        <option key={p} value={p}>
          {t.period[p]}
        </option>
      ))}
    </Select>
  )
}

/** Date fields, shown only for the custom period. */
export function CustomRange({ state }: { state: PeriodState }) {
  if (state.period !== 'custom') return null
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3">
      <Field label={t.analytics.from}>
        <Input
          type="date"
          value={state.from}
          max={state.to || undefined}
          onChange={(e) => e.target.value && state.setFrom(e.target.value)}
        />
      </Field>
      <Field label={t.analytics.to}>
        <Input
          type="date"
          value={state.to}
          min={state.from || undefined}
          onChange={(e) => e.target.value && state.setTo(e.target.value)}
        />
      </Field>
    </div>
  )
}
