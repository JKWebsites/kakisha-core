import { useState } from 'react'
import { useDeleteCapital, useDeleteDebtEntry } from '@/lib/hooks'
import type { LedgerRow } from '@/lib/capital'
import { t } from '@/lib/strings'
import { usePaging } from '@/lib/usePaging'
import { cn, formatDate, formatMoney } from '@/lib/utils'
import type { CapitalKind } from '@/types'
import { Button, Card, ConfirmDialog, Pager } from './ui'

function rowTitle(r: LedgerRow) {
  if (r.source === 'debt') return `${t.debt.entryKind[r.kind] ?? r.kind} · ${r.ref}`
  if (r.source === 'capital') {
    const cat = t.capital.categories[r.kind]?.[r.ref]
    return cat ? `${t.capital.kind[r.kind as CapitalKind]} · ${cat}` : t.capital.kind[r.kind as CapitalKind]
  }
  return `${t.capital.entryKind[r.kind] ?? r.kind} · ${r.ref}`
}

/** Paged list of ledger rows. Capital and debt entries can be deleted here. */
export function LedgerHistory({ rows, title, empty }: { rows: LedgerRow[]; title: string; empty: string }) {
  const del = useDeleteCapital()
  const delDebt = useDeleteDebtEntry()
  const [removing, setRemoving] = useState<{ kind: 'capital' | 'debt'; id: string } | null>(null)
  const paging = usePaging(rows, 20)

  return (
    <>
      {/* page changes scroll to this block, so the title stays above the rows */}
      <div ref={paging.listRef} className="scroll-below-status [overflow-anchor:none]">
        <h2 className="mb-2 font-semibold">{title}</h2>
        {rows.length === 0 ? (
          <p className="text-slate-500">{empty}</p>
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
                          r.capitalId
                            ? { kind: 'capital', id: r.capitalId }
                            : { kind: 'debt', id: r.debtEntryId as string },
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
    </>
  )
}
