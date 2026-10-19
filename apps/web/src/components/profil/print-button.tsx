'use client'

import { useCallback } from 'react'

/** Tombol cetak kartu profil — panggil dialog print bawaan browser. */
export function PrintButton() {
  const print = useCallback(() => window.print(), [])
  return (
    <button
      type="button"
      onClick={print}
      className="flex items-center gap-2 rounded-lg bg-primary-container px-space-lg py-2.5 text-label-lg text-white shadow-elev-1 transition-colors hover:bg-action"
      data-no-print
    >
      <span className="material-symbols-outlined text-[20px]">print</span>
      Cetak Kartu
    </button>
  )
}
