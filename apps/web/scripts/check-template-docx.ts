/**
 * Verifikasi template DOCX: jalur yang sama dengan aplikasi
 * (mammoth.extractRawText -> parseQuestionsFromText) harus menghasilkan
 * draft yang valid untuk setiap contoh soal di template.
 *
 * Jalankan setelah regenerate template:
 *   powershell -File scripts/make-template-docx.ps1
 *   pnpm --filter web check:template
 */
import path from 'node:path'
import * as mammoth from 'mammoth'
import { parseQuestionsFromText } from '../src/lib/docx-import'

const EXPECTED = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'ESSAY', 'TRUE_FALSE'] as const

async function main() {
  const docx = path.join(process.cwd(), 'public', 'template-impor-soal.docx')
  const { value } = await mammoth.extractRawText({ path: docx })
  const parsed = parseQuestionsFromText(value)

  console.log(`Terdeteksi ${parsed.length} soal (harapan ${EXPECTED.length}):`)
  for (const [i, p] of parsed.entries()) {
    console.log(`  ${i + 1}. [${p.draft?.type ?? 'INVALID'}] ${p.stemPreview}`)
    if (p.error) console.log(`     error: ${p.error}`)
  }

  const ok =
    parsed.length === EXPECTED.length &&
    parsed.every((p, i) => p.draft?.type === EXPECTED[i])

  console.log(ok ? 'OK: template terurai sesuai harapan.' : 'FAIL: template tidak sesuai harapan.')
  process.exit(ok ? 0 : 1)
}

void main()
