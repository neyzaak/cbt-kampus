/**
 * Definisi navigasi per-peran — modul BIASA (tanpa 'use client') agar
 * server component boleh memanggil navForRole(). Ekspor fungsi dari
 * modul 'use client' adalah client reference yang tidak bisa dipanggil
 * di server (TypeError: not a function).
 */
export type NavItem = {
  href: string
  label: string
  /** Nama ikon Material Symbols, mis. "dashboard". */
  icon: string
  badge?: string
  /** Warna badge: default biru muda, "success" teal. */
  badgeTone?: 'info' | 'success'
}

/**
 * Nav seluruh halaman dosen/admin (/admin/*). Sumber TUNGGAL — sebelumnya
 * konstanta NAV disalin per halaman dan label mulai saling lepas.
 * Halaman admin-only (institusi/pengguna/audit) memakai ADMIN_NAV penuh;
 * dosen memakai LECTURER_NAV (terfilter).
 */
export const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Beranda', icon: 'home' },
  { href: '/admin/bank', label: 'Bank Soal', icon: 'edit_square' },
  { href: '/admin/packages', label: 'Paket Ujian', icon: 'inventory_2' },
  { href: '/admin/results', label: 'Hasil & Penilaian', icon: 'grading' },
  { href: '/admin/institusi', label: 'Institusi', icon: 'domain' },
  { href: '/admin/pengguna', label: 'Pengguna', icon: 'group' },
  { href: '/admin/audit', label: 'Audit Antrean', icon: 'monitor_heart' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

const ADMIN_ONLY_HREFS = new Set(['/admin/institusi', '/admin/pengguna', '/admin/audit'])
export const LECTURER_NAV: NavItem[] = ADMIN_NAV.filter(
  (n) => !ADMIN_ONLY_HREFS.has(n.href),
)

/** Nav mahasiswa (/exam, /riwayat, /profil) — sumber tunggal halaman peserta. */
export const STUDENT_NAV: NavItem[] = [
  { href: '/exam', label: 'Ruang Ujian', icon: 'quiz' },
  { href: '/riwayat', label: 'Riwayat Ujian', icon: 'history_edu' },
  { href: '/profil', label: 'Profil & Pengaturan', icon: 'account_circle' },
]

/**
 * Nav sesuai peran — halaman bersama dosen/admin (/admin, bank, paket,
 * hasil) memilih dari sini, bukan hardcode LECTURER_NAV yang membuat
 * item khusus admin hilang saat admin masuk ke halaman itu.
 */
export function navForRole(role: string): NavItem[] {
  return role === 'ADMIN' || role === 'SUPER_ADMIN' ? ADMIN_NAV : LECTURER_NAV
}
