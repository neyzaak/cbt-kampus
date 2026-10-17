/**
 * Shared authorization guards for authoring routers.
 */
import { TRPCError } from '@trpc/server'
import { prisma } from '@cbt/db'
import type { SessionUser } from './context'

/**
 * PRD §3 scope: a LECTURER may only author inside courses they teach.
 * ADMIN/SUPER_ADMIN bypass. Throws FORBIDDEN otherwise. Used by
 * question.create/update and package.create — every write path.
 */
export async function assertCourseAccess(courseId: string, user: SessionUser): Promise<void> {
  if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') return
  const teaches = await prisma.course.findFirst({
    where: { id: courseId, lecturers: { some: { id: user.id } } },
    select: { id: true },
  })
  if (!teaches) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'You do not teach this course' })
  }
}
