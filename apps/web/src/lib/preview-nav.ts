import type { NavItem } from '@/components/layout/app-shell'

/**
 * Menu sidebar untuk halaman /preview/* — memudahkan berpindah antar
 * permukaan UI (shell, player, proktor, dosen) dari satu tempat.
 */
export const PREVIEW_NAV: NavItem[] = [
  { href: '/preview', label: 'Indeks Preview', icon: 'grid_view' },
  { href: '/preview/shell', label: 'Shell Dashboard', icon: 'dashboard' },
  { href: '/preview/student', label: 'Exam Player', icon: 'fact_check' },
  { href: '/preview/proctor', label: 'Proktor', icon: 'shield_person', badge: 'Fase 3' },
  { href: '/preview/lecturer', label: 'Dosen', icon: 'edit_square', badge: 'Fase 4' },
  { href: '/preview/profil', label: 'Profil & Pengaturan', icon: 'account_circle', badge: 'Fase 5' },
  { href: '/login', label: 'Masuk (Login)', icon: 'login' },
  { href: '/', label: 'Beranda', icon: 'home' },
]
