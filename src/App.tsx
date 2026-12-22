import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { AuthProvider, useAuth } from '@/lib/auth'
import { t } from '@/lib/strings'
import Analytics from '@/pages/Analytics'
import SpecialistAnalytics from '@/pages/SpecialistAnalytics'
import Capital from '@/pages/Capital'
import Credit from '@/pages/Credit'
import Employees from '@/pages/Employees'
import Home from '@/pages/Home'
import Kanban from '@/pages/Kanban'
import Login from '@/pages/Login'
import Notifications from '@/pages/Notifications'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
})

function Gate() {
  const { loading, profile, isManager } = useAuth()
  if (loading) {
    return <div className="p-8 text-center text-slate-500">{t.msg.loading}</div>
  }
  if (!profile) return <Login />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="kanban" element={<Kanban />} />
        <Route path="notifications" element={<Notifications />} />
        <Route
          path="employees"
          element={isManager ? <Employees /> : <Navigate to="/" replace />}
        />
        <Route
          path="capital"
          element={isManager ? <Capital /> : <Navigate to="/" replace />}
        />
        <Route
          path="credit"
          element={isManager ? <Credit /> : <Navigate to="/" replace />}
        />
        <Route
          path="analytics"
          element={isManager ? <Analytics /> : <SpecialistAnalytics />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}
