'use client'

/**
 * /exam — pintu peserta (dilindungi middleware RBAC).
 * ?session=<id> → exam.join → getAttempt (konten soal + jawaban tersimpan)
 * → ExamPlayer dengan renderer soal nyata (sprint konten soal).
 * Layar non-player memakai AppShell (konsisten dengan tampilan utama);
 * ExamPlayer saat attempt aktif tetap imersif tanpa kerangka.
 */
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { api } from '@/api/trpc'
import { AppShell } from '@/components/layout/app-shell'
import { STUDENT_NAV } from '@/lib/nav'
import { ExamPlayer, type ExamPlayerBootstrap, type QuestionSlotContext, type SubmitResult } from '@/components/exam/exam-player'
import { QuestionBody, type SlimQuestion } from '@/components/exam/question-body'
import { ExamResult } from '@/components/exam/exam-result'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * Kerangka halaman peserta — AppShell yang sama dengan halaman lain agar
 * /exam tidak terasa terpisah dari tampilan utama web. `wide` untuk layar
 * daftar sesi/hasil; default = kartu terpusat (gate sandi, status, error).
 * Pengecualian disengaja: ExamPlayer saat attempt AKTIF dirender TANPA
 * Shell (imersif) — sidebar nav di tengah ujian adalah lubang anti-cheat.
 */
function Shell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { data: session } = useSession()
  return (
    <AppShell
      role={(session?.user?.role as string | undefined) ?? 'STUDENT'}
      userName={(session?.user?.name as string | undefined) ?? 'Peserta'}
      userTitle="Peserta Ujian"
      nav={STUDENT_NAV}
    >
      {wide ? (
        <main className="mx-auto w-full max-w-2xl px-space-md py-space-lg">{children}</main>
      ) : (
        <main className="flex min-h-[70dvh] items-center justify-center p-4">
          <Card className="w-full max-w-md shadow-elev-2">
            <CardHeader className="items-center space-y-1 text-center">
              <div
                aria-hidden="true"
                className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary-container text-on-primary-container"
              >
                <span className="material-symbols-outlined text-[26px]">school</span>
              </div>
              <CardTitle className="text-lg">Ruang Ujian</CardTitle>
            </CardHeader>
            <CardContent>{children}</CardContent>
          </Card>
        </main>
      )}
    </AppShell>
  )
}

function ExamEntry() {
  const params = useSearchParams()
  const sessionId = params.get('session')
  const join = api.exam.join.useMutation()

  // Join sekali per ?session=… (idempoten: reconnect/resume pakai attempt
  // yang sama). Tanpa ini mutation tak pernah dipanggil → data! crash.
  useEffect(() => {
    if (sessionId && !join.data) join.mutate({ sessionId }, { onError: () => undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  // ?result=1 — layar hasil pasca-submit (join menolak attempt selesai).
  if (sessionId && params.get('result') === '1') {
    return <StudentResult sessionId={sessionId} />
  }

  if (!sessionId) {
    // Tanpa ?session — daftar sesi nyata dari getSchedule (terpublikasi,
    // mahasiswa terdaftar). Klik = mulai dari sini, tanpa URL manual.
    return <SessionList />
  }

  if (join.isPending) {
    return (
      <Shell>
        <p className="text-center text-body-md text-on-surface-variant" role="status">
          Memasuki ruang ujian…
        </p>
      </Shell>
    )
  }

  if (join.isError) {
    // Password salah ATAU sesi berpassword — minta input, jangan dead-end,
    // karena join awal tak menyertakan password (PRD §7: password gating).
    if (join.error.message === 'Invalid exam password') {
      return (
        <Shell>
          <PasswordGate session={sessionId} onUse={(pw) => join.mutate({ sessionId, password: pw }, { onError: () => undefined })} />
        </Shell>
      )
    }
    return (
      <Shell>
        <div className="space-y-3">
          <p className="text-body-sm text-destructive" role="alert">
            {join.error.message}
          </p>
          <p className="text-body-sm text-on-surface-variant">
            Pastikan sesi aktif, Anda terdaftar pada mata kuliahnya, dan berada di
            jaringan yang diizinkan.
          </p>
        </div>
      </Shell>
    )
  }

  // Render pertama sebelum useEffect menembakkan join — jangan sentuh data.
  if (!join.data) {
    return (
      <Shell>
        <p className="text-center text-body-md text-on-surface-variant" role="status">
          Memasuki ruang ujian…
        </p>
      </Shell>
    )
  }

  const d = join.data!
  const bootstrap: ExamPlayerBootstrap = {
    attemptId: d.attemptId,
    examTitle: d.examTitle,
    nim: d.nim ?? undefined,
    studentName: d.studentName ?? undefined,
    endsAt: d.endsAt,
    // Ruang SSE (/api/rt) — broadcast proctor + TIME_EXTENDED live.
    sessionId,
    // Riwayat pengumuman pengawas (tahan reload — SSE tak memutar ulang).
    announcements: d.announcements,
    config: {
      allowBackNav: d.config.allowBackNav,
      requireFullscreen: d.config.requireFullscreen,
      fullscreenExitLimit: d.config.fullscreenExitLimit,
      allowReview: d.config.allowReview,
      referenceText: d.config.referenceText ?? undefined,
    },
    // Layout beku dibentuk saat join; cast dari JsonValue.
    layout: d.layout as unknown as ExamPlayerBootstrap['layout'],
  }

  return <LiveAttempt bootstrap={bootstrap} layout={d.layout as ExamPlayerBootstrap['layout']} showScore={d.config.showScore} />
}

/**
 * Muat konten nyata (getAttempt) lalu pasang renderer soal. Dipisah agar
 * useQuery tidak berjalan sebelum join selesai.
 */
/** Gate password sesi: muncul saat join ditolak karena sesi berpassword. */
function PasswordGate({ session, onUse }: { session: string; onUse: (pw: string) => void }) {
  const [pw, setPw] = useState('')
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (pw.length >= 1) onUse(pw)
      }}
    >
      <p className="text-body-sm text-on-surface">
        Sesi ini dilindungi kata sandi masuk dari pengampu.
      </p>
      <input
        type="password"
        value={pw}
        onChange={(e) => setPw(e.target.value)}
        placeholder="Kata sandi sesi"
        className="h-10 w-full rounded-lg bg-surface-container-lowest px-3 text-body-md text-on-surface outline-none ring-1 ring-outline-variant/40 focus:ring-2 focus:ring-action"
        required
      />
      <button
        type="submit"
        disabled={pw.length < 1}
        className="h-9 w-full rounded-full bg-action px-4 text-label-md font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50"
      >
        Masuk Ujian
      </button>
    </form>
  )
}

function LiveAttempt({
  bootstrap,
  layout,
  showScore,
}: {
  bootstrap: ExamPlayerBootstrap
  layout: ExamPlayerBootstrap['layout'] | undefined
  showScore: boolean
}) {
  const [result, setResult] = useState<SubmitResult | null>(null)
  const attempt = api.exam.getAttempt.useQuery(
    { attemptId: bootstrap.attemptId },
    { refetchOnWindowFocus: false, retry: 1 },
  )

  // Konten per id + urutan opsi beku per slot (PRD §4.2).
  const { contentBy, optionOrderBy } = useMemo(() => {
    const contentBy = new Map<string, SlimQuestion>()
    for (const s of attempt.data?.sections ?? []) {
      for (const q of s.questions) contentBy.set(q.questionVersionId, q)
    }
    const optionOrderBy = new Map<string, string[]>()
    for (const s of layout?.sections ?? []) {
      for (const q of s.questions) {
        if (q.optionOrder) optionOrderBy.set(q.questionVersionId, q.optionOrder)
      }
    }
    return { contentBy, optionOrderBy }
  }, [attempt.data, layout])

  if (attempt.isPending) {
    return (
      <Shell>
        <p className="text-center text-body-md text-on-surface-variant" role="status">
          Memuat konten soal…
        </p>
      </Shell>
    )
  }
  if (attempt.isError) {
    return (
      <Shell>
        <p className="text-center text-body-sm text-destructive" role="alert">
          {attempt.error.message}
        </p>
      </Shell>
    )
  }

  if (result) {
    return (
      <Shell wide>
        <ExamResult title={bootstrap.examTitle} score={result.score} breakdown={result.breakdown} showScore={showScore} />
      </Shell>
    )
  }

  return (
    <ExamPlayer
      bootstrap={{ ...bootstrap, initialAnswers: attempt.data.answers }}
      renderQuestion={(ctx: QuestionSlotContext) => {
        const q = contentBy.get(ctx.questionVersionId)
        if (!q) {
          return (
            <p className="text-body-md text-error">
              Konten soal tidak ditemukan — hubungi pengawas.
            </p>
          )
        }
        return (
          <QuestionBody
            question={q}
            optionOrder={optionOrderBy.get(ctx.questionVersionId)}
            value={ctx.answer?.value}
            flagged={ctx.answer?.isFlagged ?? false}
            onAnswer={ctx.onAnswer}
            onFlag={ctx.onFlag}
          />
        )
      }}
      // Tab Reference: hanya muncul bila pengampu mengisi lembar acuan.
      referenceTitle={bootstrap.config.referenceText ? 'Lembar Acuan Ujian' : undefined}
      // Tab Review: konten soal (stem/tipe/points) untuk daftar tinjauan.
      reviewContent={
        new Map(
          [...contentBy.entries()].map(([id, q]) => [
            id,
            { type: String(q.type), stem: q.stem, points: Number(q.points ?? 0) },
          ]),
        )
      }
      onSubmitted={(r) => setResult(r)}
    />
  )
}

/**
 * Hasil pasca-submit mahasiswa — satu query getMyResult. Sebelum pengampu
 * merilis: kartu jujur "menunggu rilis", tanpa angka.
 */
function StudentResult({ sessionId }: { sessionId: string }) {
  const result = api.grading.getMyResult.useQuery({ sessionId })

  if (result.isPending) {
    return (
      <Shell>
        <p className="text-center text-body-md text-on-surface-variant" role="status">
          Memuat hasil…
        </p>
      </Shell>
    )
  }
  if (result.isError) {
    return (
      <Shell>
        <p className="text-body-sm text-destructive" role="alert">{result.error.message}</p>
        <Link href="/exam" className="mt-2 inline-block text-label-md text-action underline">
          Kembali ke Daftar Sesi
        </Link>
      </Shell>
    )
  }

  const d = result.data
  if (!d.released) {
    // showScore=false = pengampu memang menyembunyikan skor (config),
    // bukan "belum dirilis" — pesan jangan menyesatkan.
    if (!d.showScore) {
      return (
        <Shell>
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="material-symbols-outlined text-[36px] text-on-surface-variant">
              lock
            </span>
            <p className="text-title-md text-on-surface">Jawaban terkirim</p>
            <p className="text-body-sm text-on-surface-variant">
              {d.title} — skor disembunyikan pengampu untuk ujian ini. Jawaban
              Anda tersimpan dan sudah dikumpulkan.
            </p>
            <Link
              href="/exam"
              className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-action py-2.5 text-label-lg text-white shadow-sm transition-colors hover:bg-primary-container"
            >
              Kembali ke Daftar Sesi
            </Link>
          </div>
        </Shell>
      )
    }
    return (
      <Shell>
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="material-symbols-outlined text-[36px] text-on-surface-variant">
            hourglass_top
          </span>
          <p className="text-title-md text-on-surface">Jawaban terkirim</p>
          <p className="text-body-sm text-on-surface-variant">
            {d.title} — hasil belum dirilis pengampu. Anda akan melihat skor di
            daftar sesi setelah dosen merilisnya.
          </p>
          <Link
            href="/exam"
            className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-action py-2.5 text-label-lg text-white shadow-sm transition-colors hover:bg-primary-container"
          >
            Kembali ke Daftar Sesi
          </Link>
        </div>
      </Shell>
    )
  }

  return (
    <Shell wide>
      <ExamResult
        title={d.title}
        score={d.score}
        breakdown={
          (Array.isArray(d.breakdown) ? d.breakdown : (d.breakdown as { entries?: unknown[] } | null)?.entries) ?? []
        }
        showScore
      />
    </Shell>
  )
}

/**
 * Daftar sesi nyata (getSchedule). Kartu jujur: window belum terbuka = tombol
 * mati dengan alasan; window tertutup tidak ditawarkan; ada attempt = status.
 */
function SessionList() {
  const schedule = api.exam.getSchedule.useQuery(undefined, { refetchInterval: 30_000 })

  if (schedule.isPending) {
    return (
      <Shell>
        <p className="text-center text-body-md text-on-surface-variant" role="status">
          Memuat jadwal ujian…
        </p>
      </Shell>
    )
  }
  if (schedule.isError) {
    return (
      <Shell>
        <p className="text-body-sm text-destructive" role="alert">
          {schedule.error.message}
        </p>
      </Shell>
    )
  }

  const rows = schedule.data
  const wib = (d: Date | string) => new Date(d).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

  return (
    <Shell wide>
      <div className="flex flex-col gap-space-md">
        <div>
          <h1 className="text-title-lg text-on-surface">Ruang Ujian</h1>
          <p className="text-body-sm text-on-surface-variant">
            Daftar muncul otomatis setelah pengampu memublikasikan sesi ({wib(new Date())} waktu klien)
          </p>
        </div>

        {rows.length === 0 && (
          <Card className="shadow-elev-1">
            <CardContent className="flex flex-col items-center gap-2 p-space-lg pt-space-lg text-center">
              <span className="material-symbols-outlined text-[36px] text-on-surface-variant">
                event_busy
              </span>
              <p className="text-body-md text-on-surface">Belum ada sesi ujian</p>
              <p className="text-body-sm text-on-surface-variant">
                Pengampu mata kuliah Anda belum membuka sesi ujian hari ini.
              </p>
            </CardContent>
          </Card>
        )}

        {rows.map((s) => {
          const resume = s.attemptStatus === 'ACTIVE' || s.attemptStatus === 'PAUSED'
          const canStart = resume || (s.isOpen && s.attemptStatus === null)
          const style = canStart
            ? 'bg-action text-white hover:bg-primary-container shadow-sm'
            : 'bg-surface-container text-on-surface-variant pointer-events-none'
          return (
            <Card key={s.id} className="shadow-elev-1">
              {/* pt eksplisit: kartu ini tanpa CardHeader, default pt-0 membuat chip menempel tepi atas */}
              <CardContent className="flex flex-col gap-space-sm p-space-md pt-space-md">
                <div className="flex items-start justify-between gap-space-sm">
                  <div className="min-w-0">
                    <p className="text-title-md text-on-surface">{s.title}</p>
                    <p className="text-body-sm text-on-surface-variant">
                      {s.room} · {wib(s.startAt)}–{wib(s.windowUntil)} · {s.durationMin} menit
                    </p>
                  </div>
                  <span
                    style={
                      s.isOpen
                        ? { backgroundColor: '#dce1ff', color: '#0037b0' }
                        : undefined
                    }
                    className="shrink-0 rounded-full bg-surface-container px-2.5 py-1 text-label-sm font-semibold text-on-surface-variant"
                  >
                    {s.isOpen ? 'Berlangsung' : 'Belum dibuka'}
                  </span>
                </div>
                {s.attemptStatus && (
                  <p className="text-label-md text-on-surface-variant">
                    Status pengerjaan Anda:{' '}
                    <strong className="text-on-surface">
                      {s.attemptStatus === 'SUBMITTED' || s.attemptStatus === 'GRADED'
                        ? `Selesai${s.score != null ? ` (skor ${s.score})` : ''}`
                        : resume
                          ? 'Belum submit'
                          : s.attemptStatus}
                    </strong>
                    {s.attemptStatus === 'SUBMITTED' || s.attemptStatus === 'GRADED'
                      ? s.score != null
                        ? ''
                        : ' — skor menunggu rilis pengampu'
                      : ''}
                  </p>
                )}
                {s.released &&
                  (s.attemptStatus === 'SUBMITTED' || s.attemptStatus === 'GRADED') && (
                    <Link
                      href={`/exam?session=${s.id}&result=1`}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-action/10 py-2.5 text-label-lg text-action shadow-elev-1 transition-colors hover:bg-action/[0.15]"
                    >
                      <span className="material-symbols-outlined text-[18px]">grading</span>
                      Lihat Hasil
                    </Link>
                  )}
                <Link
                  href={`/exam?session=${s.id}`}
                  aria-disabled={!canStart}
                  className={`inline-flex w-full items-center justify-center rounded-lg py-2.5 text-label-lg transition-colors ${style}`}
                >
                  {resume ? 'Lanjutkan Pengerjaan' : canStart ? 'Mulai Pengerjaan' : 'Menunggu Window'}
                </Link>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </Shell>
  )
}

export default function ExamPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center text-body-md text-on-surface-variant">
          Memuat…
        </div>
      }
    >
      <ExamEntry />
    </Suspense>
  )
}

// Renderer slot opsional — dipakai saat konten soal tersedia (sprint konten).
export type { QuestionSlotContext }
