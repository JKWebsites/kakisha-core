import { CustomRange, PeriodSelect } from '@/components/PeriodPicker'
import { Card } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { useOrders, usePayments, useSpecialistReport } from '@/lib/hooks'
import { salaryOwed, salaryPaid } from '@/lib/salary'
import { t } from '@/lib/strings'
import { usePeriod } from '@/lib/usePeriod'
import { cn, formatMoney } from '@/lib/utils'
import type { Currency } from '@/types'

function Stat({
  label,
  value,
  tone,
  className,
}: {
  label: string
  value: string | number
  tone?: string
  className?: string
}) {
  return (
    <Card className={className}>
      <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{label}</div>
      <div className={cn('text-2xl font-bold tabular-nums', tone)}>{value}</div>
    </Card>
  )
}

function Money({
  title,
  hint,
  rows,
  tone,
}: {
  title: string
  hint: string
  rows: { currency: Currency; amount: number }[]
  tone: string
}) {
  return (
    <Card className="col-span-2 sm:col-span-1">
      <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{title}</div>
      {rows.length === 0 ? (
        <div className="text-2xl font-bold">—</div>
      ) : (
        <div className="space-y-0.5">
          {rows.map((x) => (
            <div key={x.currency} className={cn('text-xl font-bold break-words sm:text-2xl', tone)}>
              {formatMoney(x.amount, x.currency)}
            </div>
          ))}
        </div>
      )}
      <div className="mt-1 text-xs text-slate-400">{hint}</div>
    </Card>
  )
}

export default function SpecialistAnalytics() {
  const { effectiveUserId, viewAs, demo } = useAuth()
  const state = usePeriod()
  // Preview and demo compute locally; a real specialist uses the database function.
  const local = demo || !!viewAs
  const { data: report, isLoading, error } = useSpecialistReport(
    state.range.start,
    state.range.end,
    effectiveUserId,
    local,
  )

  const { data: orders = [] } = useOrders()
  const { data: allPayments = [] } = usePayments()
  const myPayments = allPayments.filter((p) => p.employee_id === effectiveUserId)

  const me = report?.team.find((m) => m.id === effectiveUserId)
  const total = me?.total ?? 0
  const done = me?.done ?? 0
  const rate = total ? Math.round((done / total) * 100) : 0

  const team = report?.team ?? []
  const maxDone = Math.max(1, ...team.map((m) => m.done))
  // Same score = same place.
  const place = 1 + team.filter((m) => m.done > done).length
  const avg = team.length ? team.reduce((s, m) => s + m.done, 0) / team.length : 0
  const a = report?.agreement

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.mine.title}</h1>
        <PeriodSelect state={state} />
      </div>

      <CustomRange state={state} />

      {!effectiveUserId ? (
        <Card className="text-center text-sm text-slate-500">{t.mine.noEmployee}</Card>
      ) : error ? (
        <Card className="text-sm text-red-600">{(error as Error).message}</Card>
      ) : isLoading || !report ? (
        <div className="p-8 text-center text-slate-500">{t.msg.loading}</div>
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-3 sm:grid-cols-3">
            <Stat label={t.mine.orders} value={total} />
            <Stat label={t.mine.done} value={done} tone="text-emerald-600" />
            <Stat label={t.mine.rate} value={`${rate}%`} className="col-span-full sm:col-span-1" />
            <Stat label={t.mine.active} value={report.active} />
            <Stat
              label={t.mine.overdue}
              value={report.overdue}
              tone={report.overdue > 0 ? 'text-red-600' : undefined}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {a?.type === 'fixed' ? (
              <Card className="col-span-2">
                <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.mine.fixedSalary}</div>
                <div className="text-xl font-bold break-words sm:text-2xl">
                  {formatMoney(a.value, 'GEL')}{' '}
                  <span className="text-sm font-normal text-slate-500">/ {t.mine.perMonth}</span>
                </div>
              </Card>
            ) : (
              <>
                <Money
                  title={t.mine.earned}
                  hint={t.mine.earnedHint}
                  rows={report.earned}
                  tone="text-emerald-600"
                />
                <Money
                  title={t.mine.pending}
                  hint={t.mine.pendingHint}
                  rows={report.pending}
                  tone="text-slate-700"
                />
                <Money
                  title={t.payroll.received}
                  hint={t.payroll.receivedHint}
                  rows={salaryPaid(myPayments, state.range.start, state.range.end)}
                  tone="text-emerald-600"
                />
                <Money
                  title={t.payroll.due}
                  hint={t.payroll.owedHint}
                  rows={salaryOwed(orders, myPayments, effectiveUserId)}
                  tone="text-amber-600"
                />
                {a?.type === 'percent' && (
                  <div className="col-span-2 text-xs text-slate-500">
                    {t.mine.percentAgreement}: {a.value}%
                  </div>
                )}
              </>
            )}
          </div>

          <Card>
            <h2 className="text-sm font-semibold">{t.mine.compare}</h2>
            <p className="mb-3 text-xs text-slate-500">{t.mine.compareHint}</p>
            {team.length === 0 ? (
              <div className="text-sm text-slate-500">{t.mine.empty}</div>
            ) : (
              <>
                <div className="mb-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg bg-indigo-50 px-3 py-2">
                    <div className="text-xs text-indigo-700">{t.mine.place}</div>
                    <div className="text-lg font-bold text-indigo-700">
                      {place} / {team.length}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-3 py-2">
                    <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{t.mine.teamAvg}</div>
                    <div className="text-lg font-bold">{avg.toFixed(1)}</div>
                  </div>
                </div>
                <ul className="space-y-3">
                  {team.map((m) => {
                    const isMe = m.id === effectiveUserId
                    return (
                      <li key={m.id}>
                        <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                          <span
                            className={cn(
                              'min-w-0 break-words',
                              isMe ? 'font-semibold text-indigo-700' : 'text-slate-700',
                            )}
                          >
                            {m.name}
                            {isMe && ` (${t.mine.you})`}
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">
                            {m.done}
                            <span className="font-normal text-slate-400"> / {m.total}</span>
                          </span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={cn(
                              'h-full rounded-full',
                              isMe ? 'bg-indigo-500' : 'bg-slate-400',
                            )}
                            style={{ width: `${(m.done / maxDone) * 100}%` }}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-4 text-xs text-slate-400">{t.mine.hiddenSalaries}</p>
              </>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
