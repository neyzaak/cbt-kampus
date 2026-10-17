'use client'

/**
 * /exam — pintu peserta (dilindungi middleware RBAC).
 * ?session=<id> → exam.join → ExamPlayer (bootstrap dari hasil join).
 *
 * Konten soal per pertanyaan masih placeholder sampai getAttempt
 * diimplementasi (sprint konten soal).
 */
import { Suspense, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { api } from '@/api/trpc'
import { ExamPlayer, type ExamPlayerBootstrap, type QuestionSlotContext } from '@/components/exam/exam-player'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-container-low p-4">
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
  )
}

function ExamEntry() {
  const params = useSearchParams()
  const sessionId = params.get('session')
  const join = api.exam.join.useMutation()

  if (!sessionId) {
    return (
      <div className="space-y-3 text-center">
        <CardDescription>
          Sesi ujian tidak ditentukan. Buka sesi dari dashboard, atau tambahkan{' '}
          <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[12px]">
            {'?session=<id>'}
          </code>{' '}
          pada URL.
        </CardDescription>
        <Link href="/" className="inline-block text-label-lg text-primary underline">
          Kembali ke beranda
        </Link>
      </div>
    )
  }

  if (join.isPending) {
    return (
      <p className="text-center text-body-md text-on-surface-variant" role="status">
        Memasuki ruang ujian…
      </p>
    )
  }

  if (join.isError) {
    return (
      <div className="space-y-3">
        <p className="text-body-sm text-destructive" role="alert">
          {join.error.message}
        </p>
        <p className="text-body-sm text-on-surface-variant">
          Pastikan sesi aktif, Anda terdaftar pada mata kuliahnya, dan berada di
          jaringan yang diizinkan.
        </p>
      </div>
    )
  }

  const d = join.data!
  const bootstrap: ExamPlayerBootstrap = {
    attemptId: d.attemptId,
    examTitle: d.examTitle,
    nim: d.nim ?? undefined,
    studentName: d.studentName ?? undefined,
    endsAt: d.endsAt,
    config: {
      allowBackNav: d.config.allowBackNav,
      requireFullscreen: d.config.requireFullscreen,
      fullscreenExitLimit: d.config.fullscreenExitLimit,
    },
    // Layout beku dibentuk saat join; cast dari JsonValue.
    layout: d.layout as unknown as ExamPlayerBootstrap['layout'],
  }

  return (
    <ExamPlayer
      bootstrap={bootstrap}
      onSubmitted={() => {
        // TODO(sprint hasil): arahkan ke halaman hasil ujian.
        window.location.href = '/'
      }}
    />
  )

  // Placeholder renderer default (tanpa renderQuestion): konten soal
  // dimuat oleh getAttempt pada sprint konten soal.
  void useState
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
