import Link from 'next/link'
import { AppShell } from '@/components/layout/app-shell'
import { PREVIEW_NAV } from '@/lib/preview-nav'

/**
 * PREVIEW Fase 4 — placeholder halaman dosen sampai question builder
 * (referensi: question_builder_form) selesai dibangun.
 */
export default function LecturerPreviewPage() {
  return (
    <AppShell role="DOSEN" userName="Dr. Bambang Surya" userTitle="Dosen Pengampu" nav={PREVIEW_NAV}>
      <div className="mx-auto max-w-3xl space-y-space-md rounded-xl bg-panel p-space-xl text-center shadow-elev-1">
        <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-primary-fixed text-action">
          <span className="material-symbols-outlined text-[34px]">edit_square</span>
        </span>
        <h1 className="font-headline-md text-headline-md text-ink">Halaman Dosen — Fase 4</h1>
        <p className="font-body-md text-body-md text-ink-soft">
          Question builder (paket ujian, editor soal, import) menyusul sesuai referensi{' '}
          <strong className="font-semibold text-ink">question_builder_form</strong>. Komponen lama
          masih bisa dipulihkan dari commit{' '}
          <code className="rounded bg-panel-dim px-1.5 py-0.5 font-mono text-[13px]">26b824a</code>.
        </p>
        <div className="flex flex-wrap justify-center gap-space-sm pt-space-xs">
          <Link
            href="/preview"
            className="rounded-xl bg-action px-space-md py-2.5 font-label-lg text-label-lg text-white shadow-elev-1 transition-colors hover:bg-primary-container"
          >
            Kembali ke Indeks
          </Link>
          <Link
            href="/preview/proctor"
            className="rounded-xl bg-panel-soft px-space-md py-2.5 font-label-lg text-label-lg text-ink transition-colors hover:bg-panel-raised"
          >
            Lihat Dashboard Proktor
          </Link>
        </div>
      </div>
    </AppShell>
  )
}
