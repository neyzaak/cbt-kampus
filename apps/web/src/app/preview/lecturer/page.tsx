import { AppShell } from '@/components/layout/app-shell'
import { PREVIEW_NAV } from '@/lib/preview-nav'
import { QuestionForm } from '@/components/lecturer/question-form'

/**
 * PREVIEW Fase 4 — halaman dosen: editor pertanyaan
 * (referensi: question_builder_form). Terisi konten contoh; aksi publikasi
 * hanya memvalidasi terhadap schema server (tanpa DB).
 */
export default function LecturerPreviewPage() {
  return (
    <AppShell
      role="DOSEN"
      userName="Dr. Bambang Surya"
      userTitle="Dosen Pengampu — Struktur Data"
      nav={PREVIEW_NAV}
    >
      <QuestionForm demo courseName="IF202 - Struktur Data" />
    </AppShell>
  )
}
