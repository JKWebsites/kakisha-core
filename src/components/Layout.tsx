import { BarChart3, Home, KanbanSquare, LogOut, Users } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { t } from '@/lib/strings'
import { cn } from '@/lib/utils'
import type { Role } from '@/types'

export function Layout() {
  const { profile, isManager, demo, signOut, switchDemoRole, role } = useAuth()

  const items = [
    { to: '/', label: t.nav.home, icon: Home },
    ...(isManager ? [{ to: '/analytics', label: t.nav.analytics, icon: BarChart3 }] : []),
    { to: '/kanban', label: t.nav.kanban, icon: KanbanSquare },
    { to: '/employees', label: t.nav.employees, icon: Users },
  ]

  const link = (mobile: boolean) => ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-3 rounded-lg text-sm font-medium transition',
      mobile ? 'flex-1 flex-col gap-0.5 py-2 text-[11px]' : 'px-3 py-2.5',
      isActive
        ? mobile
          ? 'text-indigo-600'
          : 'bg-indigo-50 text-indigo-700'
        : 'text-slate-500 hover:text-slate-900',
    )

  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <div className="mb-6 px-3 text-lg font-bold text-indigo-700">{t.appName}</div>
        <nav className="space-y-1">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={link(false)}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-3 border-t border-slate-100 pt-4 text-sm">
          <div className="px-1">
            <div className="truncate font-medium">{profile?.full_name}</div>
            <div className="text-xs text-slate-500">{role && t.role[role]}</div>
          </div>
          {demo && (
            <select
              className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              value={role ?? 'manager'}
              onChange={(e) => switchDemoRole(e.target.value as Role)}
            >
              <option value="manager">{t.role.manager}</option>
              <option value="specialist">{t.role.specialist}</option>
            </select>
          )}
          {!demo && (
            <button
              onClick={() => void signOut()}
              className="flex items-center gap-2 px-1 text-slate-500 hover:text-slate-900"
            >
              <LogOut size={16} />
              {t.action.logout}
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <span className="font-bold text-indigo-700">{t.appName}</span>
          {demo ? (
            <select
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
              value={role ?? 'manager'}
              onChange={(e) => switchDemoRole(e.target.value as Role)}
            >
              <option value="manager">{t.role.manager}</option>
              <option value="specialist">{t.role.specialist}</option>
            </select>
          ) : (
            <button onClick={() => void signOut()} aria-label={t.action.logout} className="text-slate-500">
              <LogOut size={18} />
            </button>
          )}
        </header>
        {demo && (
          <div className="bg-amber-50 px-4 py-2 text-xs text-amber-800">{t.msg.demoMode}</div>
        )}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white md:hidden">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={link(true)}>
            <Icon size={20} />
            <span className="max-w-full truncate px-1">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
