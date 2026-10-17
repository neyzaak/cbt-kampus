'use client'

import { useEffect, useRef, useState } from 'react'
import { api } from '@/api/trpc'

/**
 * Anti-cheat client detection (PRD ┬º4.5):
 *  - Tab/window switch ΓåÆ Visibility API + window blur (deduped ΓÇö they often
 *    fire together for one switch)
 *  - Fullscreen exit    ΓåÆ Fullscreen API change event, counted against the
 *    package's exit limit; limitReached is the controller's trigger to
 *    force-submit (PRD: "warning ΓåÆ force submit after 3x").
 *
 * Every violation is reported through `exam.heartbeat` ΓÇö the same
 * server-side path that writes the proctor timeline (Heartbeat rows) and
 * bumps the counters in the Redis snapshot the proctor grid reads.
 *
 * Event types are kept as local literals ON PURPOSE: importing
 * `AttemptEventType` from @cbt/db would drag the Prisma client into the
 * browser bundle. The strings are validated server-side by zod.
 */

/** Matches AttemptEventType on the server (see note above). */
type ViolationType = 'TAB_SWITCH' | 'FULLSCREEN_EXIT'

export type AntiCheatViolation = {
  type: ViolationType
  count: number
  limitReached: boolean
}

type UseAntiCheatArgs = {
  attemptId: string
  /** From join config (PRD ┬º4.2 requireFullscreen). */
  requireFullscreen: boolean
  /** Force-submit after N fullscreen exits (PRD ┬º4.5); 0 = unlimited. */
  fullscreenExitLimit: number
  /** Unbind everything during submit / after the exam ended. */
  enabled?: boolean
  onViolation?: (violation: AntiCheatViolation) => void
}

/** blur + visibilitychange often fire as a pair for one switch. */
const DEDUPE_WINDOW_MS = 500

export function useAntiCheat({
  attemptId,
  requireFullscreen,
  fullscreenExitLimit,
  enabled = true,
  onViolation,
}: UseAntiCheatArgs) {
  const { mutate: reportEvent } = api.exam.heartbeat.useMutation()

  const [tabSwitches, setTabSwitches] = useState(0)
  const [fullscreenExits, setFullscreenExits] = useState(0)

  // Refs, not state: counters must be readable inside listeners without
  // stale-closure bugs, and must survive `enabled` toggles without reset.
  const tabCountRef = useRef(0)
  const fsCountRef = useRef(0)
  const lastTabEventRef = useRef(0)
  const wasFullscreenRef = useRef(false)

  // Latest-callback pattern: the player can pass an inline closure.
  const reportRef = useRef<(type: ViolationType, count: number, limitReached: boolean) => void>(
    () => undefined,
  )
  reportRef.current = (type, count, limitReached) => {
    reportEvent(
      { attemptId, event: { type, metadata: { count, limitReached } } },
      // Offline: the report is lost, but the server already knows the
      // student is OFFLINE via the 5s heartbeat gap ΓÇö that's the point.
      { onError: () => undefined },
    )
    onViolation?.({ type, count, limitReached })
  }

  // ΓöÇΓöÇ Tab / window switch (Visibility API + blur) ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  useEffect(() => {
    if (!enabled) return

    const onTabSwitch = () => {
      const now = Date.now()
      if (now - lastTabEventRef.current < DEDUPE_WINDOW_MS) return
      lastTabEventRef.current = now
      tabCountRef.current += 1
      setTabSwitches(tabCountRef.current)
      reportRef.current('TAB_SWITCH', tabCountRef.current, false)
    }
    const onVisibility = () => {
      if (document.hidden) onTabSwitch()
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onTabSwitch)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onTabSwitch)
    }
  }, [enabled])

  // ΓöÇΓöÇ Fullscreen exit (PRD ┬º4.5: warning ΓåÆ force submit after 3x) ΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇΓöÇ
  useEffect(() => {
    if (!enabled || !requireFullscreen) return

    wasFullscreenRef.current = Boolean(document.fullscreenElement)
    const onFullscreenChange = () => {
      const fullscreen = Boolean(document.fullscreenElement)
      if (wasFullscreenRef.current && !fullscreen) {
        fsCountRef.current += 1
        setFullscreenExits(fsCountRef.current)
        const limitReached =
          fullscreenExitLimit > 0 && fsCountRef.current >= fullscreenExitLimit
        reportRef.current('FULLSCREEN_EXIT', fsCountRef.current, limitReached)
      }
      wasFullscreenRef.current = fullscreen
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [enabled, requireFullscreen, fullscreenExitLimit])

  return { tabSwitches, fullscreenExits }
}
