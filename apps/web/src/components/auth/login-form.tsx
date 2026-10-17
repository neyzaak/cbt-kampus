'use client'

/**
 * LoginForm — credentials sign-in. On success, routes each role to its
 * home tree (matches the middleware RBAC matrix), honoring ?callbackUrl
 * (read from window.location.search — avoids the useSearchParams Suspense
 * bailout for a statically rendered page).
 */
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { getSession, signIn } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

function homeForRole(role?: string): string {
  switch (role) {
    case 'STUDENT':
      return '/exam'
    case 'PROCTOR':
      return '/proctor'
    case 'LECTURER':
    case 'ADMIN':
    case 'SUPER_ADMIN':
      return '/admin'
    default:
      return '/'
  }
}

export function LoginForm() {
  const router = useRouter()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await signIn('credentials', { redirect: false, identifier, password })
      if (!res || res.error) {
        // Same generic message the server sends — no enumeration client-side.
        setError('NIM/email atau kata sandi salah.')
        return
      }
      const session = await getSession()
      const callback = new URLSearchParams(window.location.search).get('callbackUrl')
      router.push(callback && callback.startsWith('/') ? callback : homeForRole(session?.user?.role))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="identifier">NIM atau Email</Label>
        <Input
          id="identifier"
          autoComplete="username"
          placeholder="211012345678 atau nama@kampus.ac.id"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Kata Sandi</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={loading || !identifier || !password}>
        {loading ? 'Memeriksa…' : 'Masuk'}
      </Button>
    </form>
  )
}
