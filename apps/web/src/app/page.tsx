import Link from 'next/link'

/** Landing page — the app is auth-gated; everything interesting is behind /login. */
export default function HomePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/60 text-lg font-bold text-primary-foreground">
        CBT
      </div>
      <h1 className="text-2xl font-semibold">CBT Kampus</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Sistem Ujian Berbasis Komputer. Masuk dengan akun SIAKAD Anda untuk melihat jadwal
        ujian, ruang monitoring, atau bank soal.
      </p>
      <Link
        href="/login"
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Masuk
      </Link>
    </main>
  )
}
