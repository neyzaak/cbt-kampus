'use client'

import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Toggle tema terang/gelap (class strategy). Keadaan awal diset script theme-init di layout. */
export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  function toggle() {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('theme', next ? 'dark' : 'light')
    } catch {
      /* abaikan — mode privat */
    }
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={dark ? 'Aktifkan tema terang' : 'Aktifkan tema gelap'}
      aria-pressed={dark ?? false}
    >
      {dark === null ? <span className="size-4" /> : dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  )
}
