import { Bell, BarChart3, Home, KanbanSquare, LogOut, Users } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { useAuth } from '@/lib/auth'
import { useNotifications } from '@/lib/hooks'
import { Capacitor } from '@capacitor/core'
import { isProduction } from '@/lib/env'
import { registerPush } from '@/lib/push'
import { t } from '@/lib/strings'
import { cn } from '@/lib/utils'
import { Logo } from './Logo'
import { PullToRefresh } from './PullToRefresh'
import { ViewAsSwitcher } from './ViewAsSwitcher'

export function Layout() {
  const { profile, isManager, demo, signOut, role, viewAs } = useAuth()
  const { pathname } = useLocation()

  // Tab title marks non-production builds so they are never mistaken for the real site.
  useEffect(() => {
    if (!isProduction && !Capacitor.isNativePlatform()) document.title = `[DEV] ${t.appName}`
  }, [])

  // Android app: after sign-in, subscribe this phone to reminders.
  const userId = profile?.id
  useEffect(() => {
    if (userId && !demo) void registerPush()
  }, [userId, demo])

  const { data: notes = [] } = useNotifications()
  const unread = notes.filter((n) => !n.read_at).length
  const badge = unread > 0 && (
    <span className="min-w-5 rounded-full bg-red-600 px-1.5 text-center text-[11px] leading-5 font-bold text-white">
      {unread > 99 ? '99+' : unread}
    </span>
  )

  const items = [
    { to: '/', label: t.nav.home, icon: Home },
    { to: '/analytics', label: t.nav.analytics, icon: BarChart3 },
    { to: '/kanban', label: t.nav.kanban, icon: KanbanSquare },
    ...(isManager ? [{ to: '/employees', label: t.nav.employees, icon: Users }] : []),
  ]

  const link = (mobile: boolean) => ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-3 rounded-lg text-sm font-medium transition',
      mobile ? 'flex-auto flex-col gap-0.5 px-0.5 py-2 text-[10px] min-[380px]:text-[11px]' : 'px-3 py-2.5',
      isActive
        ? mobile
          ? 'text-indigo-600'
          : 'bg-indigo-50 text-indigo-700'
        : 'text-slate-500 hover:text-slate-900',
    )

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <PullToRefresh />
      {/* On short / zoomed-in screens the sidebar pins to the viewport and scrolls by itself, so the
          user block and logout stay reachable. Taller screens keep the original layout. */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex [@media(max-height:760px)]:sticky [@media(max-height:760px)]:top-0 [@media(max-height:760px)]:h-dvh [@media(max-height:760px)]:self-start [@media(max-height:760px)]:overflow-y-auto">
        <div className="mb-6 px-3">
          <Logo height={46} />
        </div>
        <nav className="space-y-1">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={link(false)}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
          <NavLink to="/notifications" className={link(false)}>
            <Bell size={18} />
            {t.nav.notifications}
            {badge}
          </NavLink>
        </nav>
        <div className="mt-auto space-y-3 border-t border-slate-100 pt-4 text-sm">
          <div className="px-1">
            <div className="truncate font-medium">{profile?.full_name}</div>
            <div className="text-xs text-slate-500">{role && t.role[role]}</div>
          </div>
          <ViewAsSwitcher />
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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <Logo height={38} />
          <div className="flex items-center gap-4">
            <Link to="/notifications" aria-label={t.nav.notifications} className="relative text-slate-500">
              <Bell size={20} />
              {unread > 0 && (
                <span className="absolute -top-2 -right-2 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] leading-4 font-bold text-white">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Link>
            {!demo && (
              <button onClick={() => void signOut()} aria-label={t.action.logout} className="text-slate-500">
                <LogOut size={18} />
              </button>
            )}
          </div>
        </header>
        <ViewAsSwitcher className="border-b border-slate-200 bg-white px-4 py-2 md:hidden" />
        {viewAs && (
          <div className="hidden bg-indigo-50 px-4 py-1.5 text-xs text-indigo-700 md:block">
            {t.viewAs.label}: {role && t.role[role]}
          </div>
        )}
        {!isProduction && !demo && !Capacitor.isNativePlatform() && (
          <div className="bg-fuchsia-100 px-4 py-1.5 text-center text-xs font-semibold text-fuchsia-800">
            {t.devEnv}
          </div>
        )}
        {demo && (
          <div className="bg-amber-50 px-4 py-2 text-xs text-amber-800">{t.msg.demoMode}</div>
        )}
        {/* The Kanban board uses the full width; other pages keep the readable 7xl cap. */}
        <main className={cn('mx-auto w-full flex-1 p-4 md:p-6', pathname === '/kanban' ? 'max-w-none' : 'max-w-7xl')}>
          <Outlet />
        </main>
      </div>

      {/* In flow and sticky (not fixed): with large system text the bar grows taller and pushes the page up instead of covering it. */}
      <nav className="safe-bottom sticky bottom-0 z-40 flex overflow-x-auto border-t border-slate-200 bg-white md:hidden">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={link(true)}>
            <Icon size={20} />
            <span className="text-center leading-tight break-words">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
