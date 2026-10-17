'use client'

import { useEffect, useRef } from 'react'

export type ShortcutHandler = (event: KeyboardEvent) => void

/** Keys are modifier-combo strings, e.g. `"alt+arrowleft"`, `"alt+f"`. */
export type ShortcutMap = Record<string, ShortcutHandler>

/**
 * Global keyboard-shortcut hook (PRD ┬º4.4: Alt+ΓåÉ/ΓåÆ navigate, Alt+F flag,
 * Alt+S submit).
 *
 * Notes:
 *  - Listener binds ONCE; the map is read through a ref, so handlers may
 *    be inline closures without re-binding on every render.
 *  - Matched combos get preventDefault + stopPropagation (Alt+ΓåÉ would
 *    otherwise be browser history navigation).
 *  - `e.repeat` is ignored ΓÇö holding Alt+S can never double-submit.
 *  - Only register MODIFIER combos for global listening; bare-key entries
 *    would swallow normal typing.
 *
 * Usage (Sprint-5 player controller):
 *   useKeyboardShortcuts({
 *     'alt+arrowleft':  () => step(-1),
 *     'alt+arrowright': () => step(1),
 *     'alt+f':          () => toggleFlag(currentQuestionId),
 *     'alt+s':          openSubmitDialog,
 *   }, !submitting)
 */
export function useKeyboardShortcuts(map: ShortcutMap, enabled = true): void {
  const mapRef = useRef(map)
  mapRef.current = map

  useEffect(() => {
    if (!enabled) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return

      const modifiers = [
        e.altKey && 'alt',
        e.ctrlKey && 'ctrl',
        e.metaKey && 'meta',
      ]
        .filter(Boolean)
        .join('+')

      const key = modifiers ? `${modifiers}+${e.key.toLowerCase()}` : e.key.toLowerCase()
      const handler = mapRef.current[key]

      if (handler) {
        e.preventDefault()
        e.stopPropagation()
        handler(e)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}
