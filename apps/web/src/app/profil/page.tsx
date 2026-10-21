import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { Prisma, prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { parseNotifPrefs } from '@/lib/notif-prefs'
import { AppShell } from '@/components/layout/app-shell'
import { ADMIN_NAV, STUDENT_NAV, type NavItem } from '@/lib/nav'
import { examSettingsSchema } from '@/lib/exam-settings'
import {
  ProfileScreen,
  type ProfileData,
} from '@/components/profil/profile-screen'

export const metadata: Metadata = {
  title: 'Profil — CBT Kampus',
}
export const dynamic = 'force-dynamic'

/**
 * /profil — Profil Pengguna & Hak Akses (referensi: profil_pengajar_proktor).
 * Bisa diakses SEMUA peran yang sudah masuk (tidak dilindungi middleware).
 * Semua angka di bawah dihitung langsung dari DB; kolom biodata yang belum
 * ada di schema diberi "—" + catatan, bukan angka palsu.
 */

const NAV_BY_ROLE: Record<string, NavItem[]> = {
  STUDENT: STUDENT_NAV,
  PROCTOR: [
    { href: '/proctor', label: 'Pengawasan Ujian', icon: 'shield_person' },
    { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
  ],
  LECTURER: [
    { href: '/admin', label: 'Beranda', icon: 'home' },
    { href: '/admin/bank', label: 'Bank Soal', icon: 'edit_square' },
    { href: '/admin/packages', label: 'Paket Ujian', icon: 'inventory_2' },
    { href: '/admin/results', label: 'Hasil & Penilaian', icon: 'grading' },
    { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
  ],
}
const FALLBACK: Record<string, string> = {
  ADMIN: 'Administrator',
  SUPER_ADMIN: 'Administrator',
  LECTURER: 'Dosen Pengampu',
  PROCTOR: 'Pengawas Ruang CBT',
  STUDENT: 'Peserta Ujian',
}

/** Hak akses per peran — hanya mencantumkan kemampuan yang benar-benar hidup. */
const PERMISSIONS: Record<string, Array<{ title: string; desc: string }>> = {
  LECTURER: [
    { title: 'Bank Soal & Editor Soal', desc: 'Membuat dan mengubah versi butir soal (immut versioning).' },
    { title: 'Impor Massal DOCX', desc: 'Mengunggah template soal, pratinjau, lalu menyimpan massal ke bank.' },
    { title: 'Paket Ujian (Menyusul)', desc: 'Menyusun paket & menetapkan bobot soal — sprint paket ujian.' },
  ],
  ADMIN: [
    { title: 'Akses Penuh Dosen', desc: 'Bypass batasan per mata kuliah (matriks RBAC tRPC).' },
    { title: 'Pengawasan Ruang', desc: 'Membuka dashboard monitoring sesi ujian yang aktif.' },
  ],
  PROCTOR: [
    { title: 'Live Monitoring', desc: 'Memantau grid peserta: progres, idle, anomali tab/fullscreen.' },
    { title: 'Pengumuman Ruang', desc: 'Mengirim pesan ke seluruh peserta sesi yang sedang aktif.' },
  ],
  STUDENT: [
    { title: 'Mengikuti Ujian', desc: 'Bergabung lewat token sesi dengan autosave dan deteksi offline.' },
    { title: 'Riwayat Jawaban', desc: 'Jawaban tersimpan per soal dan dapat dilanjutkan saat reconnect.' },
  ],
  SUPER_ADMIN: [],
}

export default async function ProfilPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/login?callbackUrl=/profil')

  const userId = session.user.id
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      nim: true,
      role: true,
      isActive: true,
      prodi: true,
      phone: true,
      workplace: true,
      notificationPrefs: true,
      // Panel 2FA: status saja — secret tidak pernah ke client.
      totpEnabledAt: true,
      totpRecoveryCodes: true,
    },
  })

  const [questionsCreated, coursesTaught, sessionsProctored, attemptsJoined] = await Promise.all([
    prisma.question.count({ where: { createdById: userId } }),
    prisma.course.count({ where: { lecturers: { some: { id: userId } } } }),
    prisma.examSession.count({ where: { proctorId: userId } }),
    prisma.examAttempt.count({ where: { studentId: userId } }),
  ])

  // Riwayat ujian (mahasiswa): attempt terbaru + paket/sesi yang diikuti.
  // Skor hanya tampil bila dikonfigurasi itu + penuh (GRADED) — gating
  // sama dengan layar hasil.
  const isStudent2 = user.role === 'STUDENT'
  const historyRows = isStudent2
    ? await prisma.examAttempt.findMany({
        where: { studentId: userId, session: { schedule: { isPublished: true } } },
        select: {
          status: true,
          score: true,
          startedAt: true,
          submittedAt: true,
          session: {
            select: { package: { select: { title: true, settings: true, course: { select: { code: true } } } } },
          },
        },
        orderBy: { startedAt: 'desc' },
        take: 20,
      })
    : []
  const history = historyRows.map((a) => {
    const STATUS: Record<string, string> = {
      IN_PROGRESS: 'Berlangsung',
      PAUSED: 'Jeda (pengawas)',
      SUBMITTED: 'Terkirim — menunggu penilaian',
      GRADED: 'Selesai',
    }
    let score = '—'
    if (a.score != null) {
      const settings = examSettingsSchema.parse(a.session.package.settings)
      if (settings.showScore && a.status === 'GRADED') score = String(a.score)
    }
    return {
      title: `${a.session.package.course.code} — ${a.session.package.title}`,
      when: a.submittedAt
        ? `Dikirim ${a.submittedAt.toLocaleString('id-ID')}`
        : `Mulai ${a.startedAt.toLocaleString('id-ID')}`,
      status: STATUS[a.status] ?? a.status,
      score,
    }
  })

  const courses =
    user.role === 'LECTURER' || user.role === 'ADMIN' || user.role === 'SUPER_ADMIN'
      ? await prisma.course.findMany({
          where: { lecturers: { some: { id: userId } } },
          select: { id: true, code: true, name: true },
          orderBy: { code: 'asc' },
        })
      : []

  const role = user.role as keyof typeof NAV_BY_ROLE
  const isStudent = role === 'STUDENT'
  // Semua nav per-peran (dan fallback admin) sudah menyertakan /profil -
  // tambahan kedua sebelumnya memunculkan link ganda "Profil & Pengaturan".
  const nav: NavItem[] = NAV_BY_ROLE[role] ?? [...ADMIN_NAV]

  const stats = isStudent
    ? [
        { value: String(attemptsJoined), label: 'Ujian Diikuti', tone: 'action' as const },
        { value: String(sessionsProctored), label: 'Sesi Ujian Diawasi', tone: 'pine' as const },
        { value: '—', label: 'Kehadiran Pengawas', tone: 'ink' as const },
      ]
    : [
        { value: String(questionsCreated), label: 'Soal Dibuat', tone: 'action' as const },
        { value: String(coursesTaught), label: 'Mata Kuliah Diampu', tone: 'pine' as const },
        { value: String(sessionsProctored), label: 'Sesi Ujian Diawasi', tone: 'ink' as const },
      ]

  const data: ProfileData = {
    mode: 'live',
    breadcrumbLabel: 'Profil Pengguna',
    pageTitle: 'Profil Pengguna & Hak Akses',
    heroChip: `Akun Terverifikasi • ${role}${user.isActive ? ' Aktif' : ' Nonaktif'}`,
    name: user.name ?? '(Tanpa Nama)',
    roleTag: role,
    nipDot: `${isStudent ? 'NIM' : 'NIM/NIP'}. ${user.nim ?? '—'}`,
    prodi: user.prodi ?? 'Belum diatur',
    faculty: 'Universitas Digital Nusantara',
    email: user.email ?? '—',
    activeText: user.isActive ? 'Status Akun Aktif' : 'Akun Nonaktif',
    authorityTitle: 'Otoritas CBT',
    authorityLevel: FALLBACK[role] ?? role,
    bannerChip: 'Sesi Terautentikasi (NextAuth)',
    biodataHead: {
      title: 'Informasi Akun',
      sub: 'Diambil langsung dari tabel User basis data CBT',
      syncBadge: '',
    },
    biodataNote: isStudent
      ? 'Kolom NIM dan status akademik dikelola modul kampus (SIAKAD); nama, program studi, WhatsApp, dan ruang kerja bisa Anda sunting sendiri di panel "Ubah data mandiri".'
      : 'Kolom NIDN dan jabatan akademik diisi lewat modul kampus (PDDikti); nama, program studi, WhatsApp, dan ruang kerja bisa Anda sunting sendiri di panel "Ubah data mandiri".',
    fields: isStudent
      ? [
          { label: 'Nama Lengkap', value: user.name ?? '(Tanpa Nama)', span2: true },
          { label: 'NIM', value: user.nim ?? '—', mono: true },
          { label: 'Program Studi', value: user.prodi ?? '—' },
          { label: 'Nomor WhatsApp / Kontak Cepat', value: user.phone ?? '—', ring: true },
          { label: 'Ruang Kerja / Lab', value: user.workplace ?? '—', ring: true },
        ] as ProfileData['fields']
      : [
          { label: 'Nama Lengkap', value: user.name ?? '(Tanpa Nama)', span2: true },
          { label: 'NIM / NIP', value: user.nim ?? '—', mono: true },
          { label: 'NIDN (Nasional)', value: '—', mono: true },
          { label: 'Jabatan Akademik / Fungsional', value: '—' },
          { label: 'Program Studi', value: user.prodi ?? '—' },
          { label: 'Nomor WhatsApp / Kontak Cepat', value: user.phone ?? '—', ring: true },
          { label: 'Ruang Kerja Dosen / Lab', value: user.workplace ?? '—', ring: true },
        ] as ProfileData['fields'],
    assignment:
      role === 'LECTURER'
        ? {
            title: 'Kursus Diampu',
            sub: 'Mata kuliah yang terhubung ke akun ini',
            badge: '',
            rows: courses.length
              ? courses.map((c) => ({
                  code: c.name.slice(0, 2).toUpperCase(),
                  title: c.name,
                  sub: c.code,
                  roleLabel: 'Dosen Pengampu',
                  roleMeta: `${c.code}`,
                  primary: true,
                }))
              : [],
          }
        : null,
    permissions: PERMISSIONS[role] ?? [],
    stats,
    statYear: new Date().getFullYear().toString(),
    integrity: undefined,
    historyCount: isStudent ? attemptsJoined : sessionsProctored,
    history: isStudent ? history : null,
    device: {
      title: 'Sesi peramban ini',
      sub: (
        <>
          Cookie sesi NextAuth
          <br />
          (JWT, httpOnly)
        </>
      ),
    },
    authenticator: null,
    securityBadge: 'Kata Sandi bcrypt',
    notifPrefs: parseNotifPrefs(user.notificationPrefs as Prisma.JsonValue | null),
    // Panel 2FA — status saja: secret tidak pernah dikirim ke client.
    totp: {
      enabled: user.totpEnabledAt != null,
      recoveryRemaining: Array.isArray(user.totpRecoveryCodes)
        ? (user.totpRecoveryCodes as unknown[]).length
        : 0,
    },
    updatedNote: 'Data profil diambil langsung dari basis data saat halaman ini dibuka.',
    editable: {
      name: user.name ?? '',
      prodi: user.prodi ?? '',
      phone: user.phone ?? '',
      workplace: user.workplace ?? '',
    },
  }

  return (
    <AppShell
      role={role}
      userName={user.name ?? '(Tanpa Nama)'}
      userTitle="Profil Pengguna & Hak Akses"
      nav={nav}
    >
      <ProfileScreen {...data} />
    </AppShell>
  )
}
