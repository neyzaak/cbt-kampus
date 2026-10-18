'use client'

/**
 * ExamPlayer — controller ujian (UI Fase 2, referensi: exam_player_ui).
 * Memasang hook engine (countdown, auto-save, anti-cheat, shortcut,
 * heartbeat) ke komponen presentational baru.
 *
 * Belum termasuk (sprint berikutnya): gate layar penuh saat requireFullscreen,
 * konten soal nyata (getAttempt), Review/Reference panel.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '@/api/trpc'
import { formatClock } from '@/lib/clock'
import { Card, CardContent } from '@/components/ui/card'
import { useAntiCheat, type AntiCheatViolation } from './hooks/use-anti-cheat'
import { useAutoSave, type AnswerMap, type DraftAnswer } from './hooks/use-auto-save'
import { useCountdown } from './hooks/use-countdown'
import { useKeyboardShortcuts } from './hooks/use-keyboard-shortcuts'
import { PlayerHeader, type PlayerTab } from './player/player-header'
import { SessionBar } from './player/session-bar'
import { QuestionStage } from './player/question-stage'
import { QuestionPalette } from './player/question-palette'
import { SubmitModal } from './player/submit-modal'

export type ExamPlayerBootstrap = {
  attemptId: string
  examTitle: string
  courseCode?: string
  sesiLabel?: string
  nim?: string
  studentName?: string
  endsAt: string | number | Date
  /** SSE ruang sesi (/api/rt) — broadcast proctor + TIME_EXTENDED live. */
  sessionId?: string
  config: {
    allowBackNav: boolean
    requireFullscreen: boolean
    fullscreenExitLimit: number
  }
  layout: {
    sections: Array<{
      sectionId: string
      title: string
      questions: Array<{
        questionVersionId: string
        points?: number
        optionOrder?: string[]
      }>
    }>
  }
  initialAnswers?: AnswerMap
}

export type QuestionSlotContext = {
  questionVersionId: string
  answer: DraftAnswer | undefined
  onAnswer: (value: unknown) => void
  /** Toggle tanda tinjau soal ini (bagan flag di QuestionStage tidak enak di mobile). */
  onFlag: (flagged: boolean) => void
}

export type SubmitResult = { score: number | null; breakdown: unknown[] }
type ExamPlayerProps = {
  bootstrap: ExamPlayerBootstrap
  /** Renderer per tipe soal (PG/B-S/Essay) — Sprint konten soal. */
  renderQuestion?: (ctx: QuestionSlotContext) => ReactNode
  /** Hasil submit (skor + breakdown) — sprint hasil. */
  onSubmitted?: (result: SubmitResult) => void
  /** Kartu lembar acuan di palet (referensi: "Tabel Kompleksitas"). */
  referenceTitle?: string
  referenceSubtitle?: string
}

function isAnswered(value: unknown): boolean {
  return value != null && value !== ''
}

export function ExamPlayer({
  bootstrap,
  renderQuestion,
  onSubmitted,
  referenceTitle,
  referenceSubtitle,
}: ExamPlayerProps) {
  const { attemptId, config, layout } = bootstrap
  const endsAtMs = useMemo(() => new Date(bootstrap.endsAt).getTime(), [bootstrap.endsAt])
  /** Override dari event TIME_EXTENDED (proctor extend) — hilang saat reload. */
  const [liveEndsAt, setLiveEndsAt] = useState<number | null>(null)
  const [announce, setAnnounce] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [violation, setViolation] = useState<AntiCheatViolation | null>(null)
  const [activeTab, setActiveTab] = useState<PlayerTab>('exam')

  // Urutan soal beku (layout per attempt — randomization PRD §4.2).
  const flat = useMemo(
    () => layout.sections.flatMap((s) => s.questions.map((q) => q.questionVersionId)),
    [layout],
  )
  const pointsByQv = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of layout.sections) {
      for (const q of s.questions) if (q.points != null) m.set(q.questionVersionId, q.points)
    }
    return m
  }, [layout])

  const [currentId, setCurrentId] = useState<string | null>(flat[0] ?? null)
  const currentIndex = useMemo(
    () => flat.findIndex((id) => id === currentId),
    [flat, currentId],
  )

  // ── Auto-save (PRD §4.4) ────────────────────────────────────────────────
  const {
    answers,
    setAnswer,
    setFlag,
    status: saveStatus,
    flush,
    clearPersisted,
  } = useAutoSave({
    attemptId,
    initialAnswers: bootstrap.initialAnswers,
    enabled: !submitting,
  })

  // SSE ruang sesi: pengumuman proctor + perpanjangan waktu live.
  useEffect(() => {
    if (!bootstrap.sessionId || submitting) return
    const es = new EventSource(
      `/api/rt?sessionId=${encodeURIComponent(bootstrap.sessionId)}` +
        `&attemptId=${encodeURIComponent(attemptId)}`,
    )
    es.onmessage = (e) => {
      try {
        const ev = JSON.parse(e.data) as
          | { type: 'BROADCAST'; text: string }
          | { type: 'TIME_EXTENDED'; endsAt: string; extensionMin: number }
          | { type: 'WARN'; text: string }
          | { type: 'PING' }
        if (ev.type === 'BROADCAST' || ev.type === 'WARN') setAnnounce(ev.text)
        else if (ev.type === 'TIME_EXTENDED') setLiveEndsAt(new Date(ev.endsAt).getTime())
        // PING: koneksi hidup di sisi pengawas — tidak perlu tampil.
      } catch {
        // payload rusak - abaikan, jangan matikan stream.
      }
    }
    return () => es.close()
  }, [bootstrap.sessionId, attemptId, submitting])

  // Toast pengumuman hilang sendiri.
  useEffect(() => {
    if (!announce) return
    const id = setTimeout(() => setAnnounce(null), 8000)
    return () => clearTimeout(id)
  }, [announce])
  // ── Heartbeat 5 dtk + reconnect (PRD §4.5) — sync jam server ───────────
  const [serverNow, setServerNow] = useState<number | null>(null)
  const { mutate: sendBeat } = api.exam.heartbeat.useMutation({
    onSuccess: (d) => setServerNow(d.serverNow),
  })

  useEffect(() => {
    if (submitting) return
    const ping = () =>
      sendBeat(
        { attemptId, event: { type: 'HEARTBEAT', page: currentIndex + 1 } },
        { onError: () => undefined },
      )
    const onOnline = () =>
      sendBeat({ attemptId, event: { type: 'RECONNECT' } }, { onError: () => undefined })

    ping()
    window.addEventListener('online', onOnline)
    const id = setInterval(ping, 5_000)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', onOnline)
    }
  }, [submitting, attemptId, currentIndex, sendBeat])

  const remainingSec = useCountdown(liveEndsAt ?? endsAtMs, serverNow)
  const timerText = formatClock(remainingSec)

  // ── Anti-cheat (PRD §4.5) ───────────────────────────────────────────────
  const { tabSwitches } = useAntiCheat({
    attemptId,
    requireFullscreen: config.requireFullscreen,
    fullscreenExitLimit: config.fullscreenExitLimit,
    enabled: !submitting,
    onViolation: setViolation,
  })

  // ── Navigasi ────────────────────────────────────────────────────────────
  const step = useCallback(
    (delta: number) => {
      if (flat.length === 0) return
      const next = Math.min(flat.length - 1, Math.max(0, currentIndex + delta))
      if (!config.allowBackNav && next < currentIndex) return
      setCurrentId(flat[next])
    },
    [flat, currentIndex, config.allowBackNav],
  )

  const jumpTo = useCallback(
    (questionVersionId: string) => {
      const i = flat.indexOf(questionVersionId)
      if (i >= 0 && (config.allowBackNav || i >= currentIndex)) setCurrentId(questionVersionId)
    },
    [flat, currentIndex, config.allowBackNav],
  )

  // ── Submit (PRD §4.4 Alt+S; modal konfirmasi sesuai referensi) ──────────
  const { mutateAsync: submitAttempt } = api.exam.submit.useMutation()

  const submit = useCallback(async () => {
    setSubmitting(true)
    setConfirmOpen(false)
    try {
      await flush() // tiriskan antrean offline dulu — PRD §5
      const result = await submitAttempt({ attemptId })
      clearPersisted()
      // Hasil { score, breakdown } diteruskan ke pemanggil (sprint hasil).
      onSubmitted?.(result as SubmitResult)
    } catch {
      setSubmitting(false) // tetap di ujian; antrean terus mencoba
    }
  }, [attemptId, flush, submitAttempt, clearPersisted, onSubmitted])

  useEffect(() => {
    // PRD §4.5: limit keluar layar penuh tercapai → kirim otomatis.
    if (violation?.limitReached && !submitting) void submit()
  }, [violation, submitting, submit])

  // ── Shortcut keyboard (PRD §4.4) ────────────────────────────────────────
  useKeyboardShortcuts(
    {
      'alt+arrowleft': () => step(-1),
      'alt+arrowright': () => step(1),
      'alt+f': () => {
        if (currentId) setFlag(currentId, !(answers[currentId]?.isFlagged ?? false))
      },
      'alt+s': () => setConfirmOpen(true),
    },
    !submitting,
  )

  // ── Data palet ──────────────────────────────────────────────────────────
  const sections = useMemo(
    () =>
      layout.sections.map((s) => ({
        id: s.sectionId,
        title: s.title,
        questions: s.questions.map((q) => ({
          questionVersionId: q.questionVersionId,
          answered: isAnswered(answers[q.questionVersionId]?.value),
          flagged: answers[q.questionVersionId]?.isFlagged ?? false,
        })),
      })),
    [layout, answers],
  )

  const counts = useMemo(() => {
    const answered = flat.filter((id) => isAnswered(answers[id]?.value)).length
    const flagged = flat.filter((id) => answers[id]?.isFlagged).length
    return { answered, flagged, blank: flat.length - answered }
  }, [flat, answers])

  const currentFlagged = currentId ? (answers[currentId]?.isFlagged ?? false) : false
  const toggleFlagCurrent = useCallback(() => {
    if (currentId) setFlag(currentId, !currentFlagged)
  }, [currentId, currentFlagged, setFlag])

  const renderQuestionCtx = (qid: string): QuestionSlotContext => ({
    questionVersionId: qid,
    answer: answers[qid],
    onAnswer: (value) => setAnswer(qid, value),
    onFlag: (flagged) => setFlag(qid, flagged),
  })

  return (
    <div className="min-h-dvh bg-panel-dim">
      {announce && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 max-w-md -translate-x-1/2 rounded-xl bg-inverse-surface px-space-lg py-space-sm text-label-lg text-inverse-on-surface shadow-elev-3"
        >
          <span className="material-symbols-outlined mr-1.5 inline-block align-middle text-[18px]">
            campaign
          </span>
          {announce}
        </div>
      )}
      <PlayerHeader
        courseCode={bootstrap.courseCode}
        courseTitle={bootstrap.examTitle}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        timerText={timerText}
        saveStatus={saveStatus}
        userName={bootstrap.studentName ?? 'Peserta'}
        userId={bootstrap.nim}
        onSubmit={() => setConfirmOpen(true)}
        submitDisabled={submitting}
      />

      <SessionBar
        courseTitle={bootstrap.examTitle}
        sesiLabel={bootstrap.sesiLabel}
        nim={bootstrap.nim}
        studentName={bootstrap.studentName}
        remainingText={timerText}
        flagged={currentFlagged}
        onFlag={toggleFlagCurrent}
        onSubmit={() => setConfirmOpen(true)}
        disabled={submitting}
      />

      {activeTab === 'exam' ? (
        <div className="mx-auto w-full max-w-[1440px] px-gutter py-space-lg">
          <div className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12">
            <div className="flex flex-col gap-space-md lg:col-span-8 xl:col-span-9">
              <QuestionStage
                index={Math.max(0, currentIndex)}
                total={flat.length}
                points={currentId ? pointsByQv.get(currentId) : undefined}
                flagged={currentFlagged}
                onFlag={toggleFlagCurrent}
                onPrev={() => step(-1)}
                onNext={() => step(1)}
                canPrev={currentIndex > 0 && config.allowBackNav}
                canNext={currentIndex < flat.length - 1}
                disabled={submitting}
              >
                {currentId && renderQuestion ? (
                  renderQuestion(renderQuestionCtx(currentId))
                ) : currentId ? (
                  <p className="text-body-md text-ink-soft">
                    Konten soal #{currentIndex + 1} — endpoint konten soal
                    (getAttempt) diimplementasi pada sprint konten.
                  </p>
                ) : (
                  <p className="text-body-md text-ink-soft">Tidak ada soal.</p>
                )}
              </QuestionStage>
            </div>

            <aside className="flex flex-col gap-space-md lg:sticky lg:top-36 lg:col-span-4 xl:col-span-3">
              <QuestionPalette
                sections={sections}
                currentQuestionId={currentId}
                onSelect={jumpTo}
                disabled={submitting}
                referenceTitle={referenceTitle}
                referenceSubtitle={referenceSubtitle}
              />
            </aside>
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[1440px] px-gutter py-space-lg">
          <Card>
            <CardContent className="p-space-xl">
              <p className="text-body-md text-ink-soft">
                Tab {activeTab === 'reference' ? 'Reference (lembar acuan)' : 'Review (tinjau jawaban)'} —
                tersedia pada sprint berikutnya.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Banner pelanggaran anti-cheat */}
      {violation && !submitting && (
        <div
          role="alert"
          className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit max-w-md rounded-xl bg-error-container px-space-lg py-space-md text-body-sm text-error shadow-elev-3"
        >
          {violation.type === 'FULLSCREEN_EXIT' ? (
            <>
              Keluar mode layar penuh ({violation.count}/{config.fullscreenExitLimit}). Keluar{' '}
              {config.fullscreenExitLimit}× = ujian dikirim otomatis.
            </>
          ) : (
            <>
              Jangan berpindah tab/aplikasi — peristiwa ini dicatat proktor (
              {violation.count}).
            </>
          )}
          <button
            type="button"
            onClick={() => setViolation(null)}
            className="ml-2 font-semibold underline"
          >
            Mengerti
          </button>
        </div>
      )}

      <SubmitModal
        open={confirmOpen}
        examTitle={bootstrap.examTitle}
        answered={counts.answered}
        flagged={counts.flagged}
        blank={counts.blank}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void submit()}
        submitting={submitting}
      />

      <footer className="border-t border-line bg-panel py-space-md">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center justify-between gap-space-sm px-gutter text-label-sm text-ink-soft sm:flex-row">
          <div className="flex items-center gap-space-xs">
            <span className="material-symbols-outlined text-[16px] text-pine" aria-hidden="true">
              lock
            </span>
            <span>Secure Browser Session active • CBT Kampus Integrity Guard</span>
          </div>
          <span>© 2026 Kampus CBT Platform. University Assessment Division.</span>
        </div>
      </footer>
    </div>
  )
}
