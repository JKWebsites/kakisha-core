import { useMemo } from 'react'
import { useAuth } from './auth'
import { useEmployees, useOrders } from './hooks'

/** Orders the current user may see (specialists: only their own) plus a name lookup. */
export function useVisibleOrders() {
  const { isManager, effectiveUserId } = useAuth()
  const orders = useOrders()
  const employees = useEmployees()

  const visible = useMemo(
    () =>
      (orders.data ?? []).filter((o) => isManager || o.assigned_to === effectiveUserId),
    [orders.data, isManager, effectiveUserId],
  )
  const nameOf = useMemo(() => {
    const map = new Map((employees.data ?? []).map((e) => [e.id, e.full_name]))
    return (id: string | null) => (id ? map.get(id) : undefined)
  }, [employees.data])

  return { orders: visible, nameOf, isLoading: orders.isLoading, error: orders.error }
}
