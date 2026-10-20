/**
 * Cakupan daftar mata kuliah untuk halaman dosen (PRD §3) — pasangan dari
 * assertCourseAccess di api/guards.ts: router sudah membypass ADMIN/SUPER_ADMIN,
 * halaman server component pun harus; kalau tidak, admin non-pengampu melihat
 * daftar kosong di Bank Soal/Paket/Hasil.
 */
import type { Prisma } from '@cbt/db'

export function courseScope(user: { id: string; role: string }): Prisma.CourseWhereInput {
  if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') return {}
  return { lecturers: { some: { id: user.id } } }
}
