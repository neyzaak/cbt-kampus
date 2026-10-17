/**
 * Package content loader — sections with pinned question versions in
 * authored order. Shared by examRouter (join: layout freeze + content
 * cache warm) and the grading engine (answer keying); lives outside the
 * routers so neither router imports the other.
 */
import { prisma } from '@cbt/db'

export async function loadPackageContent(packageId: string) {
  return prisma.section.findMany({
    where: { packageId },
    orderBy: { order: 'asc' },
    include: {
      questions: {
        orderBy: { order: 'asc' },
        include: { questionVersion: true },
      },
    },
  })
}
