import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Card, Field, Input, Modal, Select } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { useEmployees, useOrders, useSaveEmployee } from '@/lib/hooks'
import { t } from '@/lib/strings'
import type { Employee, Role } from '@/types'

function EmployeeDialog({
  employee,
  demo,
  canAssignDeveloper,
  onClose,
}: {
  employee: Employee | null
  demo: boolean
  canAssignDeveloper: boolean
  onClose: () => void
}) {
  const save = useSaveEmployee()
  const [form, setForm] = useState({
    full_name: employee?.full_name ?? '',
    email: employee?.email ?? '',
    role: (employee?.role ?? 'specialist') as Role,
  })
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate(
      { input: form, id: employee?.id },
      { onSuccess: onClose, onError: (err) => setError(err.message) },
    )
  }

  return (
    <Modal title={employee?.full_name ?? t.action.add} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label={t.field.fullName}>
          <Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        </Field>
        <Field label={t.field.email}>
          <Input type="email" required disabled={!demo || !!employee} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label={t.field.role}>
          <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
            <option value="specialist">{t.role.specialist}</option>
            <option value="manager">{t.role.manager}</option>
            {(canAssignDeveloper || employee?.role === 'developer') && (
              <option value="developer">{t.role.developer}</option>
            )}
          </Select>
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t.action.cancel}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {t.action.save}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Employees() {
  const { isManager, isDeveloper, demo } = useAuth()
  const { data: employees = [], isLoading } = useEmployees()
  const { data: orders = [] } = useOrders()
  const [editing, setEditing] = useState<Employee | null>(null)
  const [creating, setCreating] = useState(false)

  const openCount = (id: string) =>
    orders.filter((o) => o.assigned_to === id && o.status !== 'shipped').length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t.nav.employees}</h1>
        {isManager && demo && (
          <Button onClick={() => setCreating(true)}>
            <Plus size={16} />
            {t.action.add}
          </Button>
        )}
      </div>

      {isManager && !demo && (
        <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-600">{t.msg.inviteHint}</p>
      )}
      {isLoading && <p className="text-slate-500">{t.msg.loading}</p>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {employees.map((e) => (
          <Card
            key={e.id}
            onClick={isManager ? () => setEditing(e) : undefined}
            className={isManager ? 'cursor-pointer hover:ring-indigo-300' : ''}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">
                {e.full_name.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{e.full_name}</div>
                <div className="truncate text-xs text-slate-500">{e.email}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">{t.role[e.role]}</div>
                <div className="text-sm font-semibold">{openCount(e.id)}</div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {(creating || editing) && (
        <EmployeeDialog
          key={editing?.id ?? 'new'}
          employee={editing}
          demo={demo}
          canAssignDeveloper={isDeveloper}
          onClose={() => {
            setCreating(false)
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
