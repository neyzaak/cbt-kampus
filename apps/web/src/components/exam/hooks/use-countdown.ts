'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Server-authoritative countdown (PRD ┬º4.4: "sync server, bukan client-only").
 *
 * `endsAtMs`    ΓÇö epoch ms of the attempt's deadline (ExamAttempt.endsAt;
 *                 recomputed server-side on extend/pause/resume ΓÇö the player
 *                 just re-receives it).
 * `serverNowMs` ΓÇö epoch ms echoed by join/heartbeat responses. The hook
 *                 measures clock skew = serverNow ΓêÆ clientNow once per sync
 *                 and applies it to every local tick, so a drifting lab
 *                 machine still shows the correct remaining time.
 *
 * Returns whole seconds remaining, clamped at 0.
 */
export function useCountdown(endsAtMs: number, serverNowMs?: number | null): number {
  const skewRef = useRef(0)

  useEffect(() => {
    if (serverNowMs != null) skewRef.current = serverNowMs - Date.now()
  }, [serverNowMs])

  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, Math.ceil((endsAtMs - (Date.now() + skewRef.current)) / 1000)),
  )

  useEffect(() => {
    // Recompute from wall-clock each tick ΓÇö never decrement blindly, so
    // tab-throttling or sleep can't accumulate drift.
    const tick = () =>
      setRemainingSec(
        Math.max(0, Math.ceil((endsAtMs - (Date.now() + skewRef.current)) / 1000)),
      )
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [endsAtMs])

  return remainingSec
}
