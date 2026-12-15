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
import { isDemo, supabase } from './supabase'

interface AuthState {
  loading: boolean
  profile: Employee | null
  role: Role | null
  isManager: boolean
  demo: boolean
  profileMissing: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  /** Demo mode only: switch between manager and specialist views. */
  switchDemoRole: (role: Role) => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const demoSeed = seedEmployees()
  const [demoRole, setDemoRole] = useState<Role>('manager')
  const [loading, setLoading] = useState(!isDemo)
  const [profile, setProfile] = useState<Employee | null>(null)
  const [profileMissing, setProfileMissing] = useState(false)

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
    const active = isDemo
      ? (demoSeed.find((e) => e.role === demoRole) ?? demoSeed[0])
      : profile
    return {
      loading,
      profile: active,
      role: active?.role ?? null,
      isManager: active?.role === 'manager',
      demo: isDemo,
      profileMissing,
      signIn: async (email, password) => {
        if (!supabase) return null
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return error ? error.message : null
      },
      signOut: async () => {
        await supabase?.auth.signOut()
        setProfile(null)
      },
      switchDemoRole: setDemoRole,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, profile, profileMissing, demoRole])

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
