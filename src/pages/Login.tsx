import { useState, type FormEvent } from 'react'
import { Logo } from '@/components/Logo'
import { Button, Card, Field, Input } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { t } from '@/lib/strings'

export default function Login() {
  const { signIn, profileMissing, signOut } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const err = await signIn(email, password)
    setError(err ? t.msg.loginFailed : '')
    setBusy(false)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm space-y-4 p-6">
        <h1 className="flex justify-center pb-1">
          <Logo size={56} stacked />
        </h1>
        {profileMissing ? (
          <>
            <p className="text-sm text-red-600">{t.msg.noProfile}</p>
            <Button variant="secondary" className="w-full" onClick={() => void signOut()}>
              {t.action.logout}
            </Button>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <Field label={t.field.email}>
              <Input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t.field.password}>
              <Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>
              {t.action.login}
            </Button>
          </form>
        )}
      </Card>
    </div>
  )
}
