'use client'

/**
 * ExamPlayer — the player controller (PRD §4.4, §4.5, §8.2). Owns all
 * runtime state and wires the hook stack together:
 *
 *   useCountdown         server-skew-corrected timer (drives TopBar)
 *   useAutoSave          10s/on-blur persistence + offline queue (§4.4)
 *   useAntiCheat         tab-switch + fullscreen-exit detection (§4.5)
 *   useKeyboardShortcuts Alt+←/→ nav, Alt+F flag, Alt+S submit (§4.4)
 *   5s heartbeat ping    presence + clock drift sync (serverNow → countdown)
 *
 * Everything visual is delegated to the presentational siblings
 * (ExamPlayerLayout, TopBar, QuestionNavigator). The per-type question
 * renderer is INJECTED via `renderQuestion` — it lands in Sprint 5 with the
 * per-type Zod contracts, without touching this controller.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api } from '@/api/trpc'
import { Button } from '@/components/ui/button'
import { ExamPlayerLayout } from './exam-player-layout'
import { TopBar } from './top-bar'
import { QuestionNavigator } from './question-navigator'
import type { PlayerSection } from './types'
import { useAutoSave, type AnswerMap, type DraftAnswer } from './hooks/use-auto-save'
import { useAntiCheat, type AntiCheatViolation } from './hooks/use-anti-cheat'
import { useCountdown } from './hooks/use-countdown'
import { useKeyboardShortcuts } from './hooks/use-keyboard-shortcuts'

export type ExamPlayerBootstrap = {
  attemptId: string
  examTitle: string
  /** ExamAttempt.endsAt from join (ISO string or epoch ms). */
  endsAt: string | number
  config: {
    allowBackNav: boolean
    requireFullscreen: boolean
    fullscreenExitLimit: number
  }
  /** Frozen per-attempt layout — join returns it via config.sections +
   *  getAttempt rehydrates the full ordering (Sprint 5). */
  layout: {
    sections: Array<{
      sectionId: string
      title: string
      questions: Array<{ questionVersionId: string; optionOrder?: string[] }>
    }>
  }
  /** Rehydrated answers (getAttempt); omitted on first join. */
  initialAnswers?: AnswerMap
}

/** Context handed to the injected question renderer. */
export type QuestionSlotContext = {
  questionVersionId: string
  answer: DraftAnswer | undefined
  onAnswer: (value: unknown) => void
}

type ExamPlayerProps = {
  bootstrap: ExamPlayerBootstrap
  /** Sprint-5 per-type question renderer plugs in here. */
  renderQuestion?: (ctx: QuestionSlotContext) => ReactNode
  onSubmitted?: () => void
}

/** Answered = non-null and non-empty (per-type precision lands Sprint 5). */
function isAnswered(value: unknown): boolean {
  return value != null && value !== ''
}

export function ExamPlayer({ bootstrap, renderQuestion, onSubmitted }: ExamPlayerProps) {
  const { attemptId, examTitle, config, layout } = bootstrap
  const endsAtMs = useMemo(() => new Date(bootstrap.endsAt).getTime(), [bootstrap.endsAt])

  const [submitting, setSubmitting] = useState(false)
  const [violation, setViolation] = useState<AntiCheatViolation | null>(null)
  // PRD §8.1: fullscreen is entered BEFORE questions render — the exit
  // detector can't judge "exits" before there was an entry, and browsers
  // require a user gesture to enter fullscreen anyway.
  const [started, setStarted] = useState(!config.requireFullscreen)

  // Flat question sequence in frozen layout order (PRD §4.2 randomization).
  const flat = useMemo(
    () => layout.sections.flatMap((s) => s.questions.map((q) => q.questionVersionId)),
    [layout],
  )
  const [currentId, setCurrentId] = useState<string | null>(flat[0] ?? null)
  const currentIndex = useMemo(
    () => flat.findIndex((id) => id === currentId),
    [flat, currentId],
  )

  // ── Persistence (§4.4) ──────────────────────────────────────────────────
  const {
    answers,
    setAnswer,
    setFlag,
    status: saveStatus,
    flush,
    clearPersisted,
  } = useAutoSave({ attemptId, initialAnswers: bootstrap.initialAnswers, enabled: !submitting })

  // ── Presence: 5s ping + reconnect; responses sync the countdown clock ──
  const [serverNow, setServerNow] = useState<number | null>(null)
  const { mutate: sendBeat } = api.exam.heartbeat.useMutation({
    onSuccess: (d) => setServerNow(d.serverNow),
  })

  useEffect(() => {
    if (!started || submitting) return
    const ping = () =>
      sendBeat(
        { attemptId, event: { type: 'HEARTBEAT', page: currentIndex + 1 } },
        { onError: () => undefined }, // offline → server flags OFFLINE via the gap itself
      )
    // Reconnect: server-side resume math handles the pause (heartbeat
    // RECONNECT branch) — the "Lanjutkan" flow from PRD §10.
    const onOnline = () =>
      sendBeat({ attemptId, event: { type: 'RECONNECT' } }, { onError: () => undefined })

    ping() // immediate presence on mount/rejoin
    window.addEventListener('online', onOnline)
    const id = setInterval(ping, 5_000)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', onOnline)
    }
  }, [started, submitting, attemptId, currentIndex, sendBeat])

  // ── Timer (§4.4) — corrected by every heartbeat's serverNow ─────────────
  const remainingSec = useCountdown(endsAtMs, serverNow)

  // ── Anti-cheat (§4.5) ───────────────────────────────────────────────────
  const { tabSwitches } = useAntiCheat({
    attemptId,
    requireFullscreen: config.requireFullscreen,
    fullscreenExitLimit: config.fullscreenExitLimit,
    enabled: started && !submitting,
    onViolation: setViolation,
  })

  // ── Navigation (§4.2 allowBackNav enforced) ─────────────────────────────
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

  // ── Submit (§4.4 Alt+S; PRD §4.5 force-submit on exit-limit) ─────────────
  const { mutateAsync: submitAttempt } = api.exam.submit.useMutation()

  const submit = useCallback(async () => {
    setSubmitting(true)
    try {
      await flush() // drain the offline queue first — PRD §5 zero data loss
      await submitAttempt({ attemptId })
      clearPersisted()
      onSubmitted?.()
    } catch {
      setSubmitting(false) // stay in the exam; the queue keeps retrying
    }
  }, [attemptId, flush, submitAttempt, clearPersisted, onSubmitted])

  const requestSubmit = useCallback(() => {
    // ponytail: native confirm — swap for the shadcn AlertDialog in the
    // Sprint-5 polish pass (same contract, nicer chrome).
    if (window.confirm('Kirim jawaban dan akhiri ujian?')) void submit()
  }, [submit])

  // Fullscreen-exit limit reached → force-submit (PRD §4.5: 3x rule).
  useEffect(() => {
    if (violation?.limitReached && !submitting) void submit()
  }, [violation, submitting, submit])

  // ── Keyboard (§4.4) ─────────────────────────────────────────────────────
  useKeyboardShortcuts(
    {
      'alt+arrowleft': () => step(-1),
      'alt+arrowright': () => step(1),
      'alt+f': () => {
        if (currentId) setFlag(currentId, !(answers[currentId]?.isFlagged ?? false))
      },
      'alt+s': requestSubmit,
    },
    started && !submitting,
  )

  // ── Navigator data (§8.2) ────────────────────────────────────────────────
  const sections: PlayerSection[] = useMemo(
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

  const enterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen()
    } catch {
      // Kiosk/SEB environments may already be locked fullscreen — proceed.
    }
    setStarted(true)
  }

  return (
    <ExamPlayerLayout
      topBar={
        <TopBar
          examTitle={examTitle}
          remainingSec={remainingSec}
          saveStatus={saveStatus}
          onSubmit={requestSubmit}
          submitting={submitting}
        />
      }
      navigator={
        <QuestionNavigator
          sections={sections}
          currentQuestionId={currentId}
          onSelect={jumpTo}
          disabled={submitting}
        />
      }
    >
      <div className="mx-auto max-w-3xl p-4 sm:p-6">
        {currentId && renderQuestion ? (
          renderQuestion({
            questionVersionId: currentId,
            answer: answers[currentId],
            onAnswer: (value) => setAnswer(currentId, value),
          })
        ) : (
          <p className="text-sm text-muted-foreground">
            Soal #{currentIndex + 1} — per-type question renderer ships in Sprint 5.
          </p>
        )}

        <div className="mt-6 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={() => step(-1)}
            disabled={currentIndex <= 0 || !config.allowBackNav || submitting}
          >
            ← Sebelumnya
          </Button>
          {tabSwitches > 0 && (
            <span role="status" className="text-xs text-amber-700 dark:text-amber-400">
              Peringatan tab-switch: {tabSwitches}
            </span>
          )}
          <Button
            size="sm"
            onClick={() => step(1)}
            disabled={currentIndex >= flat.length - 1 || submitting}
          >
            Selanjutnya →
          </Button>
        </div>
      </div>

      {/* Violation warning (§4.5: warning before force-submit) */}
      {violation && !submitting && (
        <div
          role="alert"
          className="fixed inset-x-0 top-16 z-50 mx-auto w-fit max-w-md rounded-md border border-destructive/50 bg-destructive/10 px-4 py-2.5 text-sm text-destructive backdrop-blur"
        >
          {violation.type === 'FULLSCREEN_EXIT' ? (
            <>
              Keluar mode layar penuh ({violation.count}/{config.fullscreenExitLimit}). Keluar{' '}
              {config.fullscreenExitLimit}× = ujian dikirim otomatis.
            </>
          ) : (
            <>Jangan berpindah tab/aplikasi — peristiwa ini dicatat proktor ({violation.count}).</>
          )}
          <button type="button" onClick={() => setViolation(null)} className="ml-2 underline">
            Mengerti
          </button>
        </div>
      )}

      {/* Fullscreen entry gate (§8.1) */}
      {config.requireFullscreen && !started && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background p-4">
          <div className="w-full max-w-sm text-center">
            <h2 className="text-lg font-semibold">Mode layar penuh wajib</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Ujian berjalan dalam mode layar penuh. Jangan keluar sampai ujian selesai.
            </p>
            <Button className="mt-4" onClick={() => void enterFullscreen()}>
              Mulai ujian
            </Button>
          </div>
        </div>
      )}
    </ExamPlayerLayout>
  )
}
