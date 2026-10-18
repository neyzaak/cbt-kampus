/**
 * GET /api/results/export?sessionId=…
 * Ekspor hasil satu sesi sebagai CSV. Reuse `resultsRows` (grading router)
 * dari sini juga? — bukan: `rating scope` sama, hanya format keluarannya yang
 * lain. Ctx dibangun manual supaya role + kursus-scope tetap diuji dengan
 * jalur yang sama.
 */
import { getServerSession } from 'next-auth'
import { authOptions } from '@/server/auth'
import { resultsRows } from '@/server/api/routers/grading'
import { TRPCError } from '@trpc/server'

const STATUS_ID: Record<string, string> = {
  IN_PROGRESS: 'Berlangsung',
  PAUSED: 'Jeda',
  SUBMITTED: 'Terkirim',
  GRADED: 'Selesai',
}

/** Escape CSV: kutip ganda bila ada koma/kutip/baris baru. */
function csv(v: string | number | null) {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions)
  const user = session?.user as
    | { id: string; name?: string | null; role: string; nim: string | null }
    | undefined
  if (
    !user ||
    !['LECTURER', 'ADMIN', 'SUPER_ADMIN'].includes(user.role)
  ) {
    return new Response('Unauthorized', { status: 401 })
  }

  const sessionId = new URL(req.url).searchParams.get('sessionId') ?? ''
  if (!sessionId) return new Response('sessionId wajib diisi', { status: 400 })

  let rows: Awaited<ReturnType<typeof resultsRows>>
  try {
    rows = await resultsRows(sessionId, user as never)
  } catch (e) {
    if (e instanceof TRPCError && e.code === 'NOT_FOUND') {
      return new Response('Session not found', { status: 404 })
    }
    return new Response('Forbidden', { status: 403 })
  }

  const head = ['NIM', 'Nama', 'Status', 'Skor', 'Esai_ternilai', 'Esai_total', 'Waktu_kirim']
  const body = rows.rows.map((r) =>
    [
      r.nim,
      r.name,
      STATUS_ID[r.status] ?? r.status,
      r.score ?? '',
      r.essayGraded,
      r.essayTotal,
      r.submittedAt,
    ]
      .map(csv)
      .join(','),
  )
  return new Response('\uFEFF' + [head.join(','), ...body].join('\r\n'), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="hasil-${
        /^[\w-]+$/.test(sessionId) ? sessionId : 'sesi'
      }.csv"`,
    },
  })
}
