import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LoginForm } from '@/components/auth/login-form'
import { ThemeButton } from '@/components/ui/theme-button'
import { authOptions } from '@/server/auth'

export const metadata: Metadata = {
  title: 'Masuk — CBT Kampus',
}

/**
 * Halaman masuk — kartu terpusat di kanvas akademik (referensi warna).
 * Logika form ada di LoginForm (klien); halaman ini shell server.
 */
export default async function LoginPage() {
  // Sudah masuk → lempar ke home peran (mencegah SSO mendarat balik di sini:
  // callback default NextAuth = halaman login itu sendiri).
  const existing = await getServerSession(authOptions)
  if (existing?.user) {
    const role = existing.user.role
    const home =
      role === 'STUDENT' ? '/exam' : role === 'PROCTOR' ? '/proctor' : role === 'LECTURER' || role === 'ADMIN' || role === 'SUPER_ADMIN' ? '/admin' : '/'
    redirect(home)
  }
  // SSO tampil hanya bila Keycloak terpasang (env) — tanpa env, tombol
  // tidak ada dan provider tak terdaftar (auth.ts).
  const ssoEnabled = !!(
    process.env.KEYCLOAK_ISSUER &&
    process.env.KEYCLOAK_CLIENT_ID &&
    process.env.KEYCLOAK_CLIENT_SECRET
  )
  return (
    <main className="relative flex min-h-dvh items-center justify-center bg-surface-container-low p-4">
      {/* Toggle tema: login ikut preferensi sistem secara default, tapi
          pengguna tetap bisa memilih seperti di dalam portal. */}
      <div className="fixed top-4 right-4 z-10">
        <ThemeButton />
      </div>
      <Card className="w-full max-w-sm shadow-elev-2">
        <CardHeader className="items-center space-y-2 text-center">
          <div
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-xl bg-primary-container text-on-primary-container"
          >
            <span className="material-symbols-outlined text-[26px]">school</span>
          </div>
          <CardTitle className="text-xl">CBT Kampus</CardTitle>
          <CardDescription>Universitas Digital Nusantara — masuk untuk melanjutkan</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm ssoEnabled={ssoEnabled} />
        </CardContent>
      </Card>
    </main>
  )
}
