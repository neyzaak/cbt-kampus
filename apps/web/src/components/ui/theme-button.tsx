'use client'

import { useEffect, useState } from 'react'

/** Toggle tema terang/gelap (localStorage `theme`), dipakai header + login. */
export function ThemeButton() {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])
  const flip = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('theme', next ? 'dark' : 'light')
    } catch {
      /* penyimpanan penuh/iframe — tema tetap berlaku selama tab ini. */
    }
  }
  return (
    <button
      type="button"
      onClick={flip}
      aria-label={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
    >
      <span className="material-symbols-outlined text-[20px]">
        {dark ? 'light_mode' : 'dark_mode'}
      </span>
    </button>
  )
}
