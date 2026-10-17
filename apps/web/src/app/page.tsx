/** Placeholder — antarmuka akan dibangun ulang dari referensi baru. */
export default function HomePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-8 text-center">
      <div className="space-y-2">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
          CBT
        </div>
        <h1 className="text-lg font-semibold">CBT Kampus</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Antarmuka sedang dibangun ulang. Seluruh mesin di baliknya — API
          tRPC, auth, grading, auto-save, anti-cheat, webhook SIAKAD — sudah
          siap dipakai.
        </p>
      </div>
    </main>
  )
}
