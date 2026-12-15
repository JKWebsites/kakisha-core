import { useMemo, useState } from 'react'
import { periodStart, toIsoDate, type Period } from './utils'

export type PeriodChoice = Period | 'custom'
export const PERIOD_CHOICES: PeriodChoice[] = [
  'today',
  'week',
  'month',
  'year',
  'five_years',
  'custom',
]

/** Selected reporting period; `range` is inclusive and in local time. */
export function usePeriod() {
  const [period, setPeriod] = useState<PeriodChoice>('month')
  // Custom range defaults to the current month so far.
  const [from, setFrom] = useState(() => toIsoDate(periodStart('month')))
  const [to, setTo] = useState(() => toIsoDate(new Date()))

  const range = useMemo(() => {
    if (period === 'custom') {
      return {
        start: new Date(from + 'T00:00:00'),
        end: new Date(to + 'T23:59:59.999'),
      }
    }
    const end = new Date()
    end.setHours(23, 59, 59, 999)
    return { start: periodStart(period), end }
  }, [period, from, to])

  return { period, setPeriod, from, setFrom, to, setTo, range }
}

export type PeriodState = ReturnType<typeof usePeriod>
