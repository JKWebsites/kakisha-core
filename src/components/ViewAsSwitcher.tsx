import { Eye } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useEmployees } from '@/lib/hooks'
import { t } from '@/lib/strings'
import { Select } from './ui'

/** Developer-only: preview the site as a manager or as a specific specialist. */
export function ViewAsSwitcher({ className }: { className?: string }) {
  const { isDeveloper, viewAs, setViewAs } = useAuth()
  const { data: employees = [] } = useEmployees()
  if (!isDeveloper) return null

  const specialists = employees.filter((e) => e.role === 'specialist')
  const mode = viewAs?.role ?? 'self'

  const onMode = (v: string) => {
    if (v === 'manager') setViewAs({ role: 'manager' })
    else if (v === 'specialist')
      setViewAs({ role: 'specialist', userId: specialists[0]?.id })
    else setViewAs(null)
  }

  return (
    <div className={className} title={t.viewAs.hint}>
      <div className="mb-1 hidden items-center gap-1.5 text-xs font-medium text-slate-500 md:flex">
        <Eye size={14} />
        {t.viewAs.label}
      </div>
      <div className="flex gap-2 md:block md:space-y-1.5 [&>*]:flex-1">
        <Select className="h-9 text-xs" aria-label={t.viewAs.label} value={mode} onChange={(e) => onMode(e.target.value)}>
          <option value="self">{t.viewAs.self}</option>
          <option value="manager">{t.role.manager}</option>
          <option value="specialist">{t.role.specialist}</option>
        </Select>
        {viewAs?.role === 'specialist' && (
          <Select
            className="h-9 text-xs"
            value={viewAs.userId ?? ''}
            onChange={(e) => setViewAs({ role: 'specialist', userId: e.target.value })}
          >
            {specialists.map((e) => (
              <option key={e.id} value={e.id}>
                {e.full_name}
              </option>
            ))}
          </Select>
        )}
      </div>
    </div>
  )
}
