import { useMemo } from 'react'
import { useAuth } from './auth'
import { useEmployees, useOrders } from './hooks'

/**
 * Orders the current user may see plus a name lookup. Specialists see only their own;
 * with `includeUnassigned` they also see orders nobody has taken yet (the kanban board).
 */
export function useVisibleOrders({ includeUnassigned = false } = {}) {
  const { isManager, effectiveUserId } = useAuth()
  const orders = useOrders()
  const employees = useEmployees()

  const visible = useMemo(
    () =>
      (orders.data ?? []).filter(
        (o) =>
          isManager ||
          o.assigned_to === effectiveUserId ||
          (includeUnassigned && o.assigned_to === null && o.status === 'backlog'),
      ),
    [orders.data, isManager, effectiveUserId, includeUnassigned],
  )
  const nameOf = useMemo(() => {
    const map = new Map((employees.data ?? []).map((e) => [e.id, e.full_name]))
    return (id: string | null) => (id ? map.get(id) : undefined)
  }, [employees.data])

  return { orders: visible, nameOf, isLoading: orders.isLoading, error: orders.error }
}
