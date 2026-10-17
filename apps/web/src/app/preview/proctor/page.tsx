'use client'

/**
 * PREVIEW Fase 3 — dashboard proktor dengan data mock 8 peserta
 * (tanpa DB/Redis). Mode live memakai proctor.getDashboard + polling 5 detik
 * ketika sessionId diisi.
 */
import { AppShell } from '@/components/layout/app-shell'
import { PREVIEW_NAV } from '@/lib/preview-nav'
import { ProctorDashboard } from '@/components/proctor/proctor-dashboard'
import type { DashboardParticipant } from '@/components/proctor/types'

const now = Date.now()
const ago = (sec: number) => new Date(now - sec * 1000).toISOString()

const MOCK: DashboardParticipant[] = [
  {
    attemptId: 'm1', studentName: 'Ahmad Fauzi Pratama', nim: '210401048',
    status: 'ACTIVE', remainingSec: 4462, answeredCount: 38, totalQuestions: 50, position: 39,
    tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.3.14', deviceFingerprint: 'chrome-win-01',
    lastSeenAt: ago(2), lastAnswerAt: ago(10), startedAt: ago(2760), submittedAt: null,
  },
  {
    attemptId: 'm2', studentName: 'Siti Rahmawati', nim: '210401089',
    status: 'ACTIVE', remainingSec: 3980, answeredCount: 22, totalQuestions: 50, position: 23,
    tabSwitches: 4, fullscreenExits: 1, ipAddress: '10.10.3.21', deviceFingerprint: 'chrome-win-02',
    lastSeenAt: ago(1), lastAnswerAt: ago(3), startedAt: ago(2755), submittedAt: null,
  },
  {
    attemptId: 'm3', studentName: 'Budi Santoso', nim: '210401015',
    status: 'ACTIVE', remainingSec: 3120, answeredCount: 45, totalQuestions: 50, position: 46,
    tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.3.08', deviceFingerprint: 'firefox-linux-01',
    lastSeenAt: ago(1), lastAnswerAt: ago(5), startedAt: ago(2762), submittedAt: null,
  },
  {
    attemptId: 'm4', studentName: 'Dewi Lestari', nim: '210401077',
    status: 'IDLE', remainingSec: 4110, answeredCount: 15, totalQuestions: 50, position: 16,
    tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.3.17', deviceFingerprint: 'chrome-win-03',
    lastSeenAt: ago(245), lastAnswerAt: ago(240), startedAt: ago(2758), submittedAt: null,
  },
  {
    attemptId: 'm5', studentName: 'Rizky Ramadhan', nim: '210401053',
    status: 'ACTIVE', remainingSec: 3605, answeredCount: 31, totalQuestions: 50, position: 32,
    tabSwitches: 2, fullscreenExits: 0, ipAddress: '10.10.3.44', deviceFingerprint: 'chrome-mac-01',
    lastSeenAt: ago(2), lastAnswerAt: ago(8), startedAt: ago(2759), submittedAt: null,
  },
  {
    attemptId: 'm6', studentName: 'Nabila Putri Anggraini', nim: '210401031',
    status: 'ACTIVE', remainingSec: 2044, answeredCount: 49, totalQuestions: 50, position: 50,
    tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.3.25', deviceFingerprint: 'chrome-win-04',
    lastSeenAt: ago(1), lastAnswerAt: ago(12), startedAt: ago(2761), submittedAt: null,
  },
  {
    attemptId: 'm7', studentName: 'Farhan Mahendra', nim: '210401099',
    status: 'ACTIVE', remainingSec: 4790, answeredCount: 28, totalQuestions: 50, position: 29,
    tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.3.31', deviceFingerprint: 'chrome-win-05',
    lastSeenAt: ago(3), lastAnswerAt: ago(20), startedAt: ago(2757), submittedAt: null,
  },
  {
    attemptId: 'm8', studentName: 'Kevin Jonathan', nim: '210401062',
    status: 'IDLE', remainingSec: 3895, answeredCount: 19, totalQuestions: 50, position: 20,
    tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.3.52', deviceFingerprint: 'chrome-win-06',
    lastSeenAt: ago(305), lastAnswerAt: ago(300), startedAt: ago(2763), submittedAt: null,
  },
]

export default function ProctorPreviewPage() {
  return (
    <AppShell
      role="PROKTOR"
      userName="Dr. Rina Wijaya"
      userTitle="Koordinator Pengawas CBT"
      nav={PREVIEW_NAV}
    >
      <ProctorDashboard
        courseTitle="Algoritma & Pemrograman II (Kelas A)"
        room="Ruang Lab Komputer 3"
        endsAt={new Date(now + (3600 + 14 * 60 + 22) * 1000)}
        initialParticipants={MOCK}
      />
    </AppShell>
  )
}
