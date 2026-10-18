/**
 * Dev seed — creates the four roles + one enrolled course so the login
 * flow is testable immediately. Run: pnpm --filter web seed
 *
 * All users share the dev password "password123" (hashed here).
 */
import './env' // must run first: loads apps/web/.env for standalone tsx runs
import { hash } from 'bcryptjs'
import { prisma } from '@cbt/db'

async function main() {
  const password = await hash('password123', 11)

  const admin = await prisma.user.upsert({
    where: { email: 'admin@cbt.dev' },
    update: {},
    create: { name: 'Admin CBT', email: 'admin@cbt.dev', nim: '000000001', role: 'ADMIN', passwordHash: password },
  })
  const lecturer = await prisma.user.upsert({
    where: { email: 'dosen@cbt.dev' },
    update: {},
    create: { name: 'Dr. Dosen Contoh', email: 'dosen@cbt.dev', nim: '197001012000', role: 'LECTURER', passwordHash: password },
  })
  await prisma.user.upsert({
    where: { email: 'proktor@cbt.dev' },
    update: {},
    create: { name: 'Proktor Lab 1', email: 'proktor@cbt.dev', nim: '198005152005', role: 'PROCTOR', passwordHash: password },
  })
  const student = await prisma.user.upsert({
    where: { email: 'mhs@cbt.dev' },
    update: {},
    create: { name: 'Mahasiswa Contoh', email: 'mhs@cbt.dev', nim: '211012345678', role: 'STUDENT', passwordHash: password },
  })

  await prisma.course.upsert({
    where: { code: 'CS-201' },
    update: {},
    create: {
      code: 'CS-201',
      name: 'Algoritma & Struktur Data',
      semester: 3,
      lecturers: { connect: [{ id: lecturer.id }] },
      students: { connect: [{ id: student.id }] },
    },
  })

  // Ruang lab fisik — infrastruktur bersih yang dipakai tempat sesi dibuka.
  await prisma.room.upsert({
    where: { code: 'LAB-1' },
    update: {},
    create: { code: 'LAB-1', name: 'Lab Komputer Terpadu 1', capacity: 40 },
  })

  console.log(`Seeded. Login with mhs@cbt.dev / dosen@cbt.dev / proktor@cbt.dev / admin@cbt.dev (password123)`)
  void admin
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
