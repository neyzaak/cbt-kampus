/**
 * GET /api/export/attempts/[attemptId] — bukti jawaban mahasiswa (CSV).
 * Hanya pemilik attempt (mahasiswa sendiri) atau pengampu matkul/ADMIN.
 * TIDAK berisi kunci jawaban — isi: nomor, stem, jawaban peserta, status.
 */
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { assertCourseAccess } from '@/server/api/guards'
import type { SessionUser } from '@/server/api/context'

function csvCell(value: unknown): string {
  const s = String(value ?? '')
  return /[",;\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  const { attemptId } = await params
  const session = await getServerSession(authOptions)
  const user = session?.user as SessionUser | null
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    select: {
      studentId: true,
      submittedAt: true,
      session: {
        select: {
          package: {
            select: {
              courseId: true,
              title: true,
              course: { select: { code: true } },
            },
          },
        },
      },
      answers: {
        orderBy: { savedAt: 'asc' },
        select: {
          value: true,
          isFlagged: true,
          questionVersion: { select: { stem: true } },
        },
      },
    },
  })
  if (!attempt) return NextResponse.json({ error: 'Attempt tidak ditemukan' }, { status: 404 })

  // Scope: mahasiswa milik sendiri, atau pengampu matkul / ADMIN.
  const isOwner = attempt.studentId === user.id
  if (!isOwner) {
    try {
      await assertCourseAccess(attempt.session.package.courseId, user)
    } catch {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  const rows = [['no', 'soal (stem)', 'jawaban', 'ditandai']]
  attempt.answers.forEach((a, i) => {
    rows.push([
      String(i + 1),
      a.questionVersion.stem,
      a.value == null ? '(tidak dijawab)' : JSON.stringify(a.value),
      a.isFlagged ? 'ya' : '',
    ])
  })
  const csv = rows.map((r) => r.map(csvCell).join(';')).join('\r\n')
  const filename = `jawaban-${attempt.session.package.course.code.replace(/[^\w-]/g, '_')}.csv`

  return new Response('\uFEFF' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
