'use client'

/**
 * PREVIEW — lecturer/admin surfaces (server optional).
 * QuestionEditor + ExamPackageBuilder are fully interactive locally
 * (saving shows an inline error — honest, no silent fake success).
 * Query-bound components (essay queue, results, webhook panel) render
 * their designed empty states without a session/database.
 */
import { EssayGradingUI } from '@/components/grading/essay-grading-ui'
import { ResultDashboard } from '@/components/grading/result-dashboard'
import { QuestionEditor } from '@/components/lecturer/question-editor'
import { QuestionImportDialog } from '@/components/lecturer/question-import-dialog'
import { ExamPackageBuilder } from '@/components/lecturer/exam-package-builder'
import { WebhookJobsPanel } from '@/components/admin/webhook-jobs-panel'

export default function LecturerPreview() {
  return (
    <main className="container max-w-5xl space-y-10 p-6">
      <header className="space-y-1">
        <h1 className="text-lg font-semibold">Dosen & Admin — UI Preview</h1>
        <p className="text-xs text-muted-foreground">
          Semua form interaktif. Menyimpan akan menampilkan error (server
          offline) — komponen berbasis query menampilkan empty state-nya.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Impor Soal dari DOCX</h2>
        <p className="text-xs text-muted-foreground">
          Parsing di browser — file tidak diunggah. Coba dengan .docx
          berpenomoran manual; di preview, tombol impor akan menampilkan
          error (server offline) — itulah perilaku jujurnya.
        </p>
        <QuestionImportDialog courseId="preview-course" />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Bank Soal — Question Editor</h2>
        <QuestionEditor courseId="preview-course" />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Paket Ujian — Package Builder + Konfigurasi</h2>
        <ExamPackageBuilder courseId="preview-course" />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Penilaian Essay (anonim)</h2>
        <EssayGradingUI sessionId="preview" />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Hasil Ujian — Result Dashboard</h2>
        <ResultDashboard sessionId="preview" />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Monitor Webhook SIAKAD</h2>
        <WebhookJobsPanel />
      </section>
    </main>
  )
}
