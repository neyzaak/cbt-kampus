'use client'

/**
 * ExamResult — layar pasca-submit (sprint hasil).
 *
 * Jujur sesuai PRD §4.8: skor hanya ditampilkan bila pengampu membuka
 * showScore; yang selalu benar adalah "jawaban tersimpan". Bila ada esai
 * yang belum dinilai manusia, statusnya tetap diberitahu — tidak ada skor
 * palsu.
 */
import Link from 'next/link'
import { cn } from '@/lib/utils'

export type ResultEntry = {
  questionVersionId: string
  sectionId: string
  type: string
  points: number
  earned: number | null
  status: 'correct' | 'partial' | 'incorrect' | 'unanswered' | 'ungraded'
}

const STATUS_LABEL: Record<ResultEntry['status'], string> = {
  correct: 'Benar',
  partial: 'Sebagian',
  incorrect: 'Salah',
  unanswered: 'Kosong',
  ungraded: 'Menunggu penilaian',
}

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: 'PG',
  MULTIPLE_CHOICE: 'PG Majemuk',
  TRUE_FALSE: 'B/S',
  ESSAY: 'Esai',
  MATCHING: 'Menjodohkan',
  ORDERING: 'Mengurutkan',
  FILL_BLANK: 'Isian',
}

export function ExamResult({
  title,
  score,
  breakdown,
  showScore,
}: {
  title: string
  score: number | null
  breakdown: unknown[]
  showScore: boolean
}) {
  const entries = breakdown as ResultEntry[]
  const counts = entries.reduce<Record<ResultEntry['status'], number>>(
    (acc, e) => ({ ...acc, [e.status]: (acc[e.status] ?? 0) + 1 }),
    { correct: 0, partial: 0, incorrect: 0, unanswered: 0, ungraded: 0 },
  )
  const maxPoints = entries.reduce((n, e) => n + e.points, 0)
  const earnedPoints = entries.reduce((n, e) => n + (e.earned ?? 0), 0)
  const pending = counts.ungraded > 0

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-container-low p-4">
      <div className="w-full max-w-xl rounded-xl bg-surface-container-lowest p-space-lg shadow-elev-2">
        <div className="flex items-center gap-space-sm text-pine">
          <span className="material-symbols-outlined text-[28px]">check_circle</span>
          <h1 className="text-headline-md text-on-surface">Jawaban terkirim</h1>
        </div>
        <p className="mt-1 text-body-md text-on-surface-variant">{title}</p>

        {showScore ? (
          <>
            <div className="mt-space-lg rounded-xl bg-surface-container-low p-space-lg text-center">
              <span className="text-body-sm text-on-surface-variant">Skor total</span>
              <p className="text-display-lg font-bold text-action">
                {score != null ? score.toFixed(0) : '—'}
              </p>
              {maxPoints > 0 && (
                <p className="text-label-md text-on-surface-variant">
                  {earnedPoints.toFixed(1)} / {maxPoints.toFixed(1)} poin otomatis
                </p>
              )}
            </div>
            {pending && (
              <p className="mt-2 flex items-center gap-1 text-body-sm text-on-surface-variant">
                <span className="material-symbols-outlined text-[18px] text-outline-variant">
                  hourglass_top
                </span>
                {counts.ungraded} butir esai menunggu penilaian pengampu — skor bisa naik
                setelah dinilai.
              </p>
            )}
            <div className="mt-space-md grid grid-cols-2 gap-space-sm sm:grid-cols-4">
              {(
                [
                  ['correct', counts.correct, 'text-pine'],
                  ['partial', counts.partial, 'text-action'],
                  ['incorrect', counts.incorrect, 'text-error'],
                  ['unanswered', counts.unanswered, 'text-on-surface-variant'],
                  ['ungraded', counts.ungraded, 'text-tertiary'],
                ] as Array<[ResultEntry['status'], number, string]>
              ).map(([status, n, tone]) => (
                <div key={status} className="rounded-lg bg-surface-container-low p-2 text-center">
                  <p className={cn('text-title-md', tone)}>{n}</p>
                  <p className="text-label-sm text-on-surface-variant">
                    {STATUS_LABEL[status]}
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-space-lg rounded-xl bg-surface-container-low p-space-md text-body-md text-on-surface-variant">
            Skor disembunyikan pengampu untuk ujian ini. Jawaban Anda tersimpan dan
            dikumpulkan — pengumuman skor mengikuti ketentuan pengampu (menunggu
            pengurusan penilaian).
          </p>
        )}

        <Link
          href="/exam"
          className="mt-space-lg inline-flex w-full items-center justify-center rounded-lg bg-action py-2.5 text-label-lg text-white shadow-sm transition-colors hover:bg-primary-container"
        >
          Kembali ke Daftar Sesi
        </Link>
      </div>
    </main>
  )
}
