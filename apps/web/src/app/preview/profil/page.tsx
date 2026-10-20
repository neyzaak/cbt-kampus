import { AppShell } from '@/components/layout/app-shell'
import type { NavItem } from '@/lib/nav'
import { DEFAULT_NOTIF_PREFS } from '@/lib/notif-prefs'
import { PREVIEW_NAV } from '@/lib/preview-nav'
import {
  ProfileScreen,
  type ProfileData,
} from '@/components/profil/profile-screen'

/**
 * PREVIEW Fase 5 — Profil Pengajar & Proktor
 * (referensi: profil_pengajar_proktor). Data mock disalin dari reference —
 * kecuali foto (avatar pakai inisial, konsisten dengan kartu lain) dan
 * gambar lab. Aksi demo hanya menampilkan toast jujur "tidak menyimpan".
 */

const MOCK: ProfileData = {
  mode: 'preview',
  breadcrumbLabel: 'Profil Pengajar & Proktor',
  pageTitle: 'Profil Pengguna & Hak Akses',
  notifPrefs: DEFAULT_NOTIF_PREFS,
  heroChip: 'Akun Terverifikasi • Dosen & Proktor Utama',
  name: 'Dr. Irwan Setiawan, S.Kom., M.T.',
  roleTag: 'Koordinator Lab 3',
  nipDot: 'NIP. 198204152008121002',
  prodi: 'Teknik Informatika',
  faculty: 'Fakultas Ilmu Komputer',
  email: 'irwan.setiawan@kampus.ac.id',
  activeText: 'Status Dosen Aktif',
  authorityTitle: 'Otoritas CBT',
  authorityLevel: 'Level 1 - Pengawas Inti',
  bannerChip: 'Sesi Proktor Terautentikasi (CBT-SECURE-NODE-03)',
  biodataHead: {
    title: 'Informasi Data Pengajar',
    sub: 'Sinkronisasi resmi Pangkalan Data Pendidikan Tinggi (PDDikti)',
    syncBadge: 'Terhubung PDDikti',
  },
  biodataNote:
    'Perubahan gelar akademik dan NIDN memerlukan persetujuan Bagian Administrasi Akademik (BAA). Nomor WhatsApp digunakan untuk konfirmasi darurat saat token CBT kedaluwarsa.',
  fields: [
    { label: 'Nama Lengkap & Gelar', value: 'Dr. Irwan Setiawan, S.Kom., M.T.', span2: true },
    { label: 'NIP (Nomor Induk Pegawai)', value: '198204152008121002', mono: true },
    { label: 'NIDN (Nasional)', value: '0015048201', mono: true },
    { label: 'Jabatan Akademik / Fungsional', value: 'Lektor Kepala (700 AK)', verified: true },
    { label: 'Program Studi', value: 'S1 Teknik Informatika' },
    { label: 'Nomor WhatsApp / Kontak Cepat', value: '812-9843-2210', ring: true, prefix: '+62' },
    { label: 'Ruang Kerja Dosen / Lab', value: 'Gedung Lab Komputer Lt. 3, R. 304', ring: true },
  ],
  assignment: {
    title: 'Penugasan Pengawas CBT Aktif',
    sub: 'Ujian Tengah Semester (UTS) Ganjil 2024/2025',
    badge: 'Jadwal Terbit',
    rows: [
      {
        code: 'L3',
        title: 'Laboratorium Rekayasa Perangkat Lunak',
        sub: 'Kapasitas: 45 Mahasiswa • 45 Unit Workstation',
        roleLabel: 'Koordinator Pengawas',
        roleMeta: '4 Sesi Terjadwal',
        primary: true,
      },
      {
        code: 'L1',
        title: 'Laboratorium Jaringan Komputer & Cloud',
        sub: 'Kapasitas: 40 Mahasiswa • Server Cadangan #02',
        roleLabel: 'Pengawas Pendamping',
        roleMeta: '2 Sesi Terjadwal',
      },
    ],
  },
  permissions: [
    {
      title: 'Koordinator Pengawas Lab 3',
      desc: 'Otorisasi reset password peserta dan izin force-submit di ruang lab utama.',
    },
    {
      title: 'Verifikator Bank Soal Fakultas',
      desc: 'Hak validasi taksonomi Bloom, tingkat kesulitan, dan approval butir soal.',
    },
    {
      title: 'Akses Kunci Ujian & Live Monitoring',
      desc: 'Menghasilkan token dinamis per 15 menit dan memantau status heartbeat proctoring.',
    },
  ],
  stats: [
    { value: '248', label: 'Soal Dibuat & Tervalidasi', tone: 'action', progress: 85 },
    { value: '34', label: 'Sesi Ujian Diawasi', tone: 'pine', progress: 94 },
    { value: '100%', label: 'Kehadiran Pengawas', tone: 'ink', progress: 100 },
  ],
  statYear: 'Tahun 2024',
  integrity: {
    title: 'Integritas Pengawasan',
    sub: 'Zero incident flag pada sesi lab semester ini',
  },
  historyCount: 34,
  device: { title: 'Chrome di macOS Sonoma', sub: 'IP: 192.168.1.10 • Kampus Intranet' },
  authenticator: { title: 'Google Authenticator', sub: 'Terhubung ke iPhone 15 Pro' },
  securityBadge: '2FA Aktif',
  updatedNote: (
    <>
      Terakhir diperbarui:{' '}
      <strong className="font-medium text-on-surface">24 Oktober 2024, 15:42 WIB</strong> oleh
      Administrator Akademik
    </>
  ),
}

const NAV: NavItem[] = [
  ...PREVIEW_NAV,
  { href: '/preview/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

export default function ProfilPreviewPage() {
  return (
    <AppShell
      role="Dosen"
      userName="Dr. Irwan Setiawan, S.Kom., M.T."
      userTitle="Profil Pengajar & Proktor"
      nav={NAV}
    >
      <ProfileScreen {...MOCK} />
    </AppShell>
  )
}
