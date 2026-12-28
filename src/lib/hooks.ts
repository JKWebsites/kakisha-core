import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Order, OrderInput } from '@/types'
import { repo } from './repo'

export const useOrders = () =>
  useQuery({ queryKey: ['orders'], queryFn: repo.listOrders })

export const useEmployees = () =>
  useQuery({ queryKey: ['employees'], queryFn: repo.listEmployees })

export const usePayments = () =>
  useQuery({ queryKey: ['payments'], queryFn: repo.listPayments })

export const useAddPayment = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: repo.addPayment,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payments'] }),
  })
}

export const useDeletePayment = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: repo.deletePayment,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payments'] }),
  })
}

/** Unread count shows on the bell, so it is re-checked every minute. */
export const useNotifications = () =>
  useQuery({ queryKey: ['notifications'], queryFn: repo.listNotifications, refetchInterval: 60_000 })

export const useMarkRead = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids?: string[]) => repo.markRead(ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export const useEntries = () =>
  useQuery({ queryKey: ['entries'], queryFn: repo.listEntries })

/** An income entry changes the order's received total, so orders refresh too. */
const useEntryMutation = <T,>(fn: (v: T) => Promise<void>) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['entries'] }),
        qc.invalidateQueries({ queryKey: ['orders'] }),
      ]),
  })
}
export const useCapital = () => useQuery({ queryKey: ['capital'], queryFn: repo.listCapital })
const useCapitalMutation = <T,>(fn: (v: T) => Promise<void>) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['capital'] }),
  })
}
export const useAddCapital = () => useCapitalMutation(repo.addCapital)
export const useDeleteCapital = () => useCapitalMutation(repo.deleteCapital)

export const useDebts = () => useQuery({ queryKey: ['debts'], queryFn: repo.listDebts })
export const useDebtEntries = () => useQuery({ queryKey: ['debtEntries'], queryFn: repo.listDebtEntries })
const useDebtMutation = <T,>(fn: (v: T) => Promise<void>) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['debts'] }),
        qc.invalidateQueries({ queryKey: ['debtEntries'] }),
        qc.invalidateQueries({ queryKey: ['debtSchedule'] }),
      ]),
  })
}
export const useDebtSchedule = () => useQuery({ queryKey: ['debtSchedule'], queryFn: repo.listSchedule })
export const useSaveDebt = () =>
  useDebtMutation(
    (v: { input: import('@/types').DebtInput; id?: string; draw?: { amount: number; entry_date: string } }) =>
      repo.saveDebt(v.input, v.id, v.draw),
  )
export const useAddDebtEntry = () => useDebtMutation(repo.addDebtEntry)
export const useDeleteDebtEntry = () => useDebtMutation(repo.deleteDebtEntry)
export const useAddSchedule = () => useDebtMutation(repo.addSchedule)
export const useSkipDue = () => useDebtMutation(repo.skipDue)
export const usePayDue = () => useDebtMutation(repo.payDue)

export const useAddEntry = () => useEntryMutation(repo.addEntry)
export const useDeleteEntry = () => useEntryMutation(repo.deleteEntry)

/** Key starts with 'orders' so every order change refreshes the report too. */
export const useSpecialistReport = (
  start: Date,
  end: Date,
  userId: string | null,
  local: boolean,
) =>
  useQuery({
    queryKey: ['orders', 'specialist-report', start.toISOString(), end.toISOString(), userId, local],
    queryFn: () => repo.specialistReport(start, end, userId as string, local),
    enabled: !!userId,
  })

export const useSaveOrder = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ input, id }: { input: OrderInput; id?: string }) =>
      repo.saveOrder(input, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  })
}

export const useDeleteOrder = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: repo.deleteOrder,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  })
}

export const useSetRefundDone = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => repo.setRefundDone(id, done),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  })
}

export const useSetMaterialsDone = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => repo.setMaterialsDone(id, done),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  })
}

export const useSetSalaryFinal = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number | null }) => repo.setSalaryFinal(id, amount),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  })
}

/** Optimistic status change so kanban drops feel instant. */
export const useSetStatus = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Order['status'] }) =>
      repo.setStatus(id, status),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ['orders'] })
      const prev = qc.getQueryData<Order[]>(['orders'])
      qc.setQueryData<Order[]>(['orders'], (old) =>
        old?.map((o) =>
          o.id === id
            ? { ...o, status, shipped_at: status === 'shipped' ? new Date().toISOString() : null }
            : o,
        ),
      )
      return { prev }
    },
    onError: (_e, _v, ctx) => qc.setQueryData(['orders'], ctx?.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  })
}

/** Specialist takes an unassigned backlog order by dragging it into "to do". */
export const useClaimOrder = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, userId, asSpecialist }: { id: string; userId: string; asSpecialist: boolean }) =>
      repo.claimOrder(id, userId, asSpecialist),
    onMutate: async ({ id, userId }) => {
      await qc.cancelQueries({ queryKey: ['orders'] })
      const prev = qc.getQueryData<Order[]>(['orders'])
      qc.setQueryData<Order[]>(['orders'], (old) =>
        old?.map((o) => (o.id === id ? { ...o, assigned_to: userId, status: 'todo' } : o)),
      )
      return { prev }
    },
    // Someone else may have taken it first: roll back, the refetch shows the truth.
    onError: (_e, _v, ctx) => qc.setQueryData(['orders'], ctx?.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  })
}

export const useSaveEmployee = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      input,
      id,
    }: {
      input: Parameters<typeof repo.saveEmployee>[0]
      id?: string
    }) => repo.saveEmployee(input, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employees'] }),
  })
}
