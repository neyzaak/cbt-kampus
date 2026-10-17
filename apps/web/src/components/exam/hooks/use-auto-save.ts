'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { TRPCClientError } from '@trpc/client'
import { api } from '@/api/trpc'
import type { SaveStatus } from '../types'

/**
 * useAutoSave ΓÇö PRD ┬º4.4 auto-save pipeline:
 *
 *   change ΓåÆ local state (instant, rendered) ΓöÇΓö¼ΓöÇ debounce 500ms ΓåÆ localStorage
 *                                             ΓööΓöÇ dirty queue ΓöÇΓöÇ flush on:
 *                                                  ΓÇó every 10s
 *                                                  ΓÇó window blur / tab hidden
 *                                                  ΓÇó 'online' (retry queue)
 *                                                  ΓÇó submit (manual flush)
 *
 * Offline behavior (PRD ┬º10 "flaky lab networks"):
 *  - network-failed batches stay in the dirty queue and retry every tick;
 *  - drafts are mirrored to localStorage, so a browser CRASH loses at most
 *    ~0.5s ΓÇö on remount the mirror is version-merged with server state and
 *    anything that never reached the server is re-queued immediately.
 *
 * Optimistic concurrency (schema header note 4): every local change bumps
 * the answer's `version`; the server drops any batch with version <= the
 * stored one, so replays from flaky reconnects can never clobber newer work.
 */

export type DraftAnswer = { value: unknown; isFlagged: boolean; version: number }
export type AnswerMap = Record<string, DraftAnswer>

type UseAutoSaveArgs = {
  attemptId: string
  /** Rehydrated server state (getAttempt). Merged with the local mirror. */
  initialAnswers?: AnswerMap
  enabled?: boolean
}

/** PRD ┬º4.4 cadence. */
const AUTO_SAVE_INTERVAL_MS = 10_000
/** localStorage mirror debounce ΓÇö bounds crash loss, keeps typing smooth. */
const MIRROR_DEBOUNCE_MS = 500
const STORAGE_PREFIX = 'cbt:answers:'

function readMirror(attemptId: string): AnswerMap {
  if (typeof window === 'undefined') return {}
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + attemptId) ?? '{}') as AnswerMap
  } catch {
    return {} // corrupted mirror ΓÇö discard, server state wins
  }
}

/** Higher version wins; local-only winners are marked dirty (crash queue). */
function computeInitial(initial: AnswerMap, mirror: AnswerMap) {
  const merged: AnswerMap = { ...initial }
  const recovered = new Set<string>()
  for (const [id, a] of Object.entries(mirror)) {
    const s = initial[id]
    if (!s || a.version > s.version) {
      merged[id] = a
      recovered.add(id) // never reached the server ΓåÆ re-queue immediately
    }
  }
  return { merged, recovered }
}

export function useAutoSave({
  attemptId,
  initialAnswers = {},
  enabled = true,
}: UseAutoSaveArgs) {
  const storageKey = STORAGE_PREFIX + attemptId

  // Lazy one-time init (render-phase ref pattern): merge server state with
  // any newer local queue left by a crash.
  const initRef = useRef<ReturnType<typeof computeInitial> | null>(null)
  if (!initRef.current) {
    initRef.current = computeInitial(initialAnswers, readMirror(attemptId))
  }

  const [answers, setAnswers] = useState<AnswerMap>(initRef.current.merged)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [pendingCount, setPendingCount] = useState(initRef.current.recovered.size)

  const answersRef = useRef(answers)
  answersRef.current = answers
  const dirtyRef = useRef<Set<string>>(initRef.current.recovered)
  const inFlightRef = useRef(false)

  const { mutateAsync: saveAnswers } = api.exam.saveAnswers.useMutation()

  /**
   * Drain the dirty queue. Returns true when the queue is empty/saved.
   * Used directly by the submit flow ΓÇö "zero data loss" (PRD ┬º5) means the
   * offline queue must flush before the attempt closes.
   */
  const flush = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) return true // let the in-flight batch settle
    const dirty = [...dirtyRef.current]
    if (!enabled || dirty.length === 0) return true

    const payload = dirty.map((id) => {
      const a = answersRef.current[id]
      return {
        questionVersionId: id,
        value: a?.value ?? null,
        isFlagged: a?.isFlagged ?? false,
        version: a?.version ?? 1,
      }
    })

    inFlightRef.current = true
    setStatus('saving')
    try {
      await saveAnswers({ attemptId, answers: payload })
      for (const id of dirty) dirtyRef.current.delete(id)
      setStatus('saved')
      return true
    } catch (err) {
      if (err instanceof TRPCClientError && err.data?.code) {
        // Server REJECTED the batch (e.g. attempt already closed) ΓÇö retrying
        // can never succeed. Drop the queue so it doesn't spin forever.
        for (const id of dirty) dirtyRef.current.delete(id)
        setStatus('saved')
      } else {
        // Network failure ΓÇö keep the queue; next tick or 'online' retries.
        setStatus('offline')
      }
      return false
    } finally {
      setPendingCount(dirtyRef.current.size)
      inFlightRef.current = false
    }
  }, [attemptId, enabled, saveAnswers])

  /** Update one answer (instant local, version bump marks it dirty). */
  const setAnswer = useCallback((questionVersionId: string, value: unknown) => {
    setAnswers((prev) => {
      const cur = prev[questionVersionId]
      return {
        ...prev,
        [questionVersionId]: {
          value,
          isFlagged: cur?.isFlagged ?? false,
          version: (cur?.version ?? 0) + 1,
        },
      }
    })
    dirtyRef.current.add(questionVersionId)
    setPendingCount(dirtyRef.current.size)
  }, [])

  /** Toggle the review flag (PRD ┬º4.4 ΓÇö flag is part of the saved state). */
  const setFlag = useCallback((questionVersionId: string, isFlagged: boolean) => {
    setAnswers((prev) => {
      const cur = prev[questionVersionId]
      return {
        ...prev,
        [questionVersionId]: {
          value: cur?.value ?? null,
          isFlagged,
          version: (cur?.version ?? 0) + 1,
        },
      }
    })
    dirtyRef.current.add(questionVersionId)
    setPendingCount(dirtyRef.current.size)
  }, [])

  /** After a successful submit the mirror must never resurrect the attempt. */
  const clearPersisted = useCallback(() => {
    try {
      window.localStorage.removeItem(storageKey)
    } catch {
      /* private mode ΓÇö nothing persisted, nothing to clear */
    }
  }, [storageKey])

  // Flush triggers: mount (crash-recovery queue), 10s cadence, blur/hidden.
  // ponytail: no sendBeacon on pagehide ΓÇö the 10s cadence bounds unload loss
  // to one window; add a keepalive raw route if field reports show gaps.
  useEffect(() => {
    if (!enabled) return
    void flush() // mount: anything recovered from localStorage goes out now

    const id = setInterval(() => void flush(), AUTO_SAVE_INTERVAL_MS)
    const onBlur = () => void flush()
    const onVisibility = () => {
      if (document.hidden) void flush()
    }
    const onOnline = () => void flush() // queue retry the moment we're back

    window.addEventListener('blur', onBlur)
    window.addEventListener('pagehide', onBlur)
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(id)
      void flush() // unmount (submit navigation) ΓÇö drain first
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pagehide', onBlur)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled, flush])

  // Crash-recovery mirror (debounced so typing never blocks on IO).
  useEffect(() => {
    if (!enabled) return
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(answersRef.current))
      } catch {
        /* quota/private mode ΓÇö server saves still work */
      }
    }, MIRROR_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [answers, enabled, storageKey])

  return { answers, setAnswer, setFlag, status, pendingCount, flush, clearPersisted }
}
