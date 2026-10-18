import type { Metadata } from 'next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LoginForm } from '@/components/auth/login-form'

export const metadata: Metadata = {
  title: 'Masuk — CBT Kampus',
}

/**
 * Halaman masuk — kartu terpusat di kanvas akademik (referensi warna).
 * Logika form ada di LoginForm (klien); halaman ini shell server.
 */
export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-container-low p-4">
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
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  )
}
