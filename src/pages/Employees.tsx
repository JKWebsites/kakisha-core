import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Card, Field, Input, NumberInput, Modal, ModalFooter, Select } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { useEmployees, useSaveEmployee } from '@/lib/hooks'
import { t } from '@/lib/strings'
import type { Employee, Role, SalaryType } from '@/types'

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
    active: employee?.active ?? true,
    salary_type: (employee?.salary_type ?? 'fixed') as SalaryType,
    salary_value: employee?.salary_value ?? 0,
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
        <Field label={t.worker.status}>
          <Select
            value={form.active ? 'active' : 'inactive'}
            onChange={(e) => setForm({ ...form, active: e.target.value === 'active' })}
          >
            <option value="active">{t.worker.active}</option>
            <option value="inactive">{t.worker.inactive}</option>
          </Select>
        </Field>
        {!form.active && <p className="text-xs text-slate-500">{t.worker.inactiveHint}</p>}
        <div className="space-y-3 rounded-xl bg-slate-50 p-3">
          <div className="text-sm font-semibold">{t.salary.title}</div>
          <Field label={t.salary.type}>
            <Select
              value={form.salary_type}
              onChange={(e) => setForm({ ...form, salary_type: e.target.value as SalaryType })}
            >
              <option value="fixed">{t.salary.fixed}</option>
              <option value="percent">{t.salary.percent}</option>
            </Select>
          </Field>
          <Field label={form.salary_type === 'percent' ? t.salary.percentValue : t.salary.fixedValue}>
            <NumberInput
              min={0}
              max={form.salary_type === 'percent' ? 100 : undefined}
              step="0.01"
              value={form.salary_value}
              onValue={(v) => setForm({ ...form, salary_value: v })}
            />
          </Field>
          {form.salary_type === 'percent' && (
            <p className="text-xs text-slate-500">{t.salary.percentHint}</p>
          )}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <ModalFooter className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t.action.cancel}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {t.action.save}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

export default function Employees() {
  const { isManager, isDeveloper, demo } = useAuth()
  const { data: employees = [], isLoading } = useEmployees()
  const [editing, setEditing] = useState<Employee | null>(null)
  const [creating, setCreating] = useState(false)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{t.nav.employees}</h1>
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
        {[...employees].sort((a, b) => Number(b.active) - Number(a.active)).map((e) => (
          <Card
            key={e.id}
            onClick={isManager ? () => setEditing(e) : undefined}
            className={`${isManager ? 'cursor-pointer hover:ring-indigo-300' : ''} ${e.active ? '' : 'opacity-60'}`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">
                {e.full_name.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold break-words">{e.full_name}</div>
                <div className="text-xs text-slate-500 [overflow-wrap:anywhere]">{e.email}</div>
              </div>
              <div className="shrink-0 text-right text-xs text-slate-500">
                <div>{t.role[e.role]}</div>
                {!e.active && (
                  <div className="mt-1 rounded-full bg-slate-200 px-2 py-0.5 text-slate-600">{t.worker.inactive}</div>
                )}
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
