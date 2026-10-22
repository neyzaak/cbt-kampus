/**
 * GET /api/packages/[packageId]/export-qti — unduh paket soal sebagai zip
 * QTI 2.1 (imsmanifest.xml + items/*.xml) untuk import LMS (Moodle dkk.).
 *
 * Gated: pengampu matkul / ADMIN (assertCourseAccess, sama dgn .seb).
 * Hanya soal versi AKTIF (currentVersionId) yang diekspor. Kunci jawaban
 * ikut di dalam XML — memang itu isi ekspor QTI; jangan dibagikan publik.
 */
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { assertCourseAccess } from '@/server/api/guards'
import { buildQtiBundle, type QtiQuestion } from '@/lib/qti-export'
import type { SessionUser } from '@/server/api/context'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ packageId: string }> },
) {
  const { packageId } = await params
  const session = await getServerSession(authOptions)
  const user = session?.user as SessionUser | null
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const pkg = await prisma.examPackage.findUnique({
    where: { id: packageId },
    select: {
      title: true,
      courseId: true,
      course: { select: { code: true } },
      sections: {
        orderBy: { order: 'asc' },
        select: {
          order: true,
          questions: {
            orderBy: { order: 'asc' },
            select: {
              points: true,
              questionVersion: {
                select: { id: true, type: true, stem: true, options: true, answerKey: true },
              },
            },
          },
        },
      },
    },
  })
  if (!pkg) return NextResponse.json({ error: 'Paket tidak ditemukan' }, { status: 404 })
  try {
    await assertCourseAccess(pkg.courseId, user)
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const questions: QtiQuestion[] = pkg.sections.flatMap((s) =>
    s.questions.map((sq) => ({
      id: sq.questionVersion.id,
      type: sq.questionVersion.type,
      stem: sq.questionVersion.stem,
      options: (sq.questionVersion.options as Array<{ id: string; text: string; side?: 'left' | 'right' }>) ?? [],
      answerKey: sq.questionVersion.answerKey as QtiQuestion['answerKey'],
      points: Number(sq.points),
    })),
  )
  if (questions.length === 0) {
    return NextResponse.json({ error: 'Paket belum punya soal' }, { status: 400 })
  }

  const blob = await buildQtiBundle(pkg.title, questions)
  const slug = `${pkg.course.code}-${pkg.title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return new Response(blob, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="qti-${slug}.zip"`,
    },
  })
}
