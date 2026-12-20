import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Employee, Role } from '@/types'
import { seedEmployees } from './mock'
import { unregisterPush } from './push'
import { isDemo, supabase } from './supabase'

/** Developer-only preview of how another role sees the site. */
export interface ViewAs {
  role: 'manager' | 'specialist'
  /** Specialist preview: whose orders to show. */
  userId?: string
}

interface AuthState {
  loading: boolean
  /** The real signed-in profile. */
  profile: Employee | null
  /** Role the UI currently behaves as (real role, or the developer's preview role). */
  role: Role | null
  isManager: boolean
  isDeveloper: boolean
  /** User whose orders a specialist view shows. */
  effectiveUserId: string | null
  viewAs: ViewAs | null
  setViewAs: (v: ViewAs | null) => void
  demo: boolean
  profileMissing: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)
const VIEW_KEY = 'kakisha.viewAs'

const loadViewAs = (): ViewAs | null => {
  try {
    const raw = sessionStorage.getItem(VIEW_KEY)
    return raw ? (JSON.parse(raw) as ViewAs) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(!isDemo)
  const [profile, setProfile] = useState<Employee | null>(null)
  const [profileMissing, setProfileMissing] = useState(false)
  const [viewAs, setViewAsState] = useState<ViewAs | null>(loadViewAs)

  const setViewAs = useCallback((v: ViewAs | null) => {
    setViewAsState(v)
    try {
      if (v) sessionStorage.setItem(VIEW_KEY, JSON.stringify(v))
      else sessionStorage.removeItem(VIEW_KEY)
    } catch {
      /* storage unavailable */
    }
  }, [])

  const loadProfile = useCallback(async (userId: string | null) => {
    if (!supabase || !userId) {
      setProfile(null)
      setProfileMissing(false)
      setLoading(false)
      return
    }
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
    setProfile((data as Employee | null) ?? null)
    setProfileMissing(!data)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!supabase) return
    supabase.auth
      .getSession()
      .then(({ data }) => loadProfile(data.session?.user.id ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      void loadProfile(session?.user.id ?? null)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadProfile])

  const value = useMemo<AuthState>(() => {
    const real = isDemo
      ? (seedEmployees().find((e) => e.role === 'developer') ?? null)
      : profile
    const isDeveloper = real?.role === 'developer'
    const preview = isDeveloper ? viewAs : null
    const role: Role | null = real ? (preview?.role ?? real.role) : null
    return {
      loading,
      profile: real,
      role,
      isManager: role === 'manager' || role === 'developer',
      isDeveloper,
      effectiveUserId:
        preview?.role === 'specialist' ? (preview.userId ?? null) : (real?.id ?? null),
      viewAs: preview,
      setViewAs,
      demo: isDemo,
      profileMissing,
      signIn: async (email, password) => {
        if (!supabase) return null
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return error ? error.message : null
      },
      signOut: async () => {
        await unregisterPush()
        await supabase?.auth.signOut()
        setProfile(null)
        setViewAs(null)
      },
    }
  }, [loading, profile, profileMissing, viewAs, setViewAs])

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
