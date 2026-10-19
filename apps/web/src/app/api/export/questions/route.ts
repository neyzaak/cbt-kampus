/**
 * GET /api/export/questions?courseId=... — unduh bank soal sebagai CSV.
 * Menggantikan question.export (tRPC tidak pas untuk unduhan file).
 * LECTURER/ADMIN gated + assertCourseAccess (dosen hanya matkulnya sendiri).
 */
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { assertCourseAccess } from '@/server/api/guards'
import type { SessionUser } from '@/server/api/context'

function csvCell(value: unknown): string {
  const s = String(value ?? '')
  return /[",;\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions)
  const user = session?.user as SessionUser | null
  if (!user || !['LECTURER', 'ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
    return new Response('Forbidden', { status: 403 })
  }

  const courseId = new URL(req.url).searchParams.get('courseId') ?? ''
  if (!courseId) return new Response('courseId wajib', { status: 400 })

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { code: true, name: true },
  })
  if (!course) return new Response('Course tidak ditemukan', { status: 404 })
  try {
    await assertCourseAccess(courseId, user)
  } catch {
    return new Response('Forbidden', { status: 403 })
  }

  const questions = await prisma.question.findMany({
    where: { courseId, currentVersionId: { not: null } },
    orderBy: { createdAt: 'asc' },
    include: { currentVersion: { select: { version: true, type: true, stem: true, difficulty: true, bloom: true, tags: true, explanation: true, options: true } } },
  })

  const rows = [['id', 'versi', 'tipe', 'kesulitan', 'bloom', 'tags', 'stem', 'opsi', 'pembahasan']]
  for (const q of questions) {
    const v = q.currentVersion
    if (!v) continue
    const opts = Array.isArray(v.options) ? (v.options as Array<{ text?: string; side?: string }>) : []
    rows.push([
      q.id,
      String(v.version),
      v.type,
      String(v.difficulty),
      v.bloom ?? '',
      (v.tags ?? []).join('; '),
      v.stem,
      opts
        .filter((o) => o.side !== 'right' || o.text)
        .map((o, i) => `(${i + 1}) ${o.text ?? ''}`)
        .join(' | '),
      v.explanation ?? '',
    ])
  }

  const csv = rows.map((r) => r.map(csvCell).join(';')).join('\r\n')
  const filename = `bank-soal-${course.code.replace(/[^\w-]/g, '_')}.csv`
  return new Response('\uFEFF' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
