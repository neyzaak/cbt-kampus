import type { Metadata } from 'next'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { LoginForm } from '@/components/auth/login-form'

export const metadata: Metadata = {
  title: 'Masuk — CBT Kampus',
}

/**
 * Branded login page (PRD §8-style chrome, shadcn/ui).
 * The form itself is a client component; this page stays a server shell.
 */
export default function LoginPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm border-border/60 shadow-lg">
        <CardHeader className="items-center space-y-2 text-center">
          <div
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/60 text-lg font-bold text-primary-foreground"
          >
            CBT
          </div>
          <CardTitle className="text-xl">CBT Kampus</CardTitle>
          <CardDescription>
            Sistem Ujian Berbasis Komputer — masuk untuk melanjutkan
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
        <CardFooter className="justify-center">
          <p className="text-xs text-muted-foreground">
            Gunakan NIM/email dan kata sandi SIAKAD Anda.
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}
