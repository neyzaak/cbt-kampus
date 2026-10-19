/**
 * searchRouter - pencarian global di header (kotak "Cari..."). Top-6 hasil
 * berbeda per peran: mahasiswa = sesi aktif, pengajar/admin = paket milik
 * mata kuliah yang diampu/admin. Hanya nama paket - cukup untuk lompatan
 * cepat tanpa indeks teks penuh (tambah tsvector kalau bank soal besar).
 */
import { z } from 'zod'
import { prisma } from '@cbt/db'
import { roleProcedure, router } from '../trpc'

export const searchRouter = router({
  quick: roleProcedure(['STUDENT', 'LECTURER', 'ADMIN', 'SUPER_ADMIN'])
    .input(z.object({ q: z.string().trim().min(2).max(80) }))
    .query(async ({ ctx, input }) => {
      const contains = { contains: input.q, mode: 'insensitive' as const }

      if (ctx.user.role === 'STUDENT') {
        const sessions = await prisma.examSession.findMany({
          where: { status: 'ACTIVE', package: { title: contains } },
          include: {
            room: { select: { code: true } },
            package: { select: { course: { select: { code: true } }, title: true } },
          },
          take: 6,
          orderBy: { createdAt: 'desc' },
        })
        return sessions.map((s) => ({
          label: `${s.package.course.code} - ${s.package.title}`,
          sub: `Ruang ${s.room.code}`,
          href: `/exam?session=${s.id}`,
        }))
      }

      const packages = await prisma.examPackage.findMany({
        where: {
          title: contains,
          ...(ctx.user.role === 'SUPER_ADMIN' || ctx.user.role === 'ADMIN'
            ? {}
            : { course: { lecturers: { some: { id: ctx.user.id } } } }),
        },
        select: {
          id: true,
          title: true,
          version: true,
          course: { select: { code: true } },
          _count: { select: { sections: true } },
        },
        take: 6,
        orderBy: { updatedAt: 'desc' },
      })
      return packages.map((p) => ({
        label: p.title,
        sub: `${p.course.code} - v${p.version} - ${p._count.sections} section`,
        href: '/admin/packages',
      }))
    }),
})
