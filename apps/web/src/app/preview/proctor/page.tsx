'use client'

/**
 * PREVIEW — proctor surfaces with mock participants (server optional).
 * Section 1: the participant-card grid + detail sheet with realistic states.
 * Section 2: the real (live) ProctorDashboard — it shows its designed
 * empty state without a session/database.
 */
import { useState } from 'react'
import { ProctorDashboard } from '@/components/proctor/proctor-dashboard'
import { ParticipantCard } from '@/components/proctor/participant-card'
import { ParticipantDetailSheet } from '@/components/proctor/participant-detail-sheet'
import type { DashboardParticipant } from '@/components/proctor/types'

const now = new Date().toISOString()

const MOCK: DashboardParticipant[] = [
  {
    attemptId: 'a1', studentName: 'Adi Pratama', nim: '211012340001', status: 'ACTIVE',
    remainingSec: 42 * 60, tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.1.23',
    deviceFingerprint: 'chrome-win-01', lastSeenAt: now, lastAnswerAt: now, startedAt: now, submittedAt: null,
  },
  {
    attemptId: 'a2', studentName: 'Bunga Sari', nim: '211012340002', status: 'IDLE',
    remainingSec: 38 * 60, tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.1.24',
    deviceFingerprint: 'chrome-win-02', lastSeenAt: now, lastAnswerAt: now, startedAt: now, submittedAt: null,
  },
  {
    attemptId: 'a3', studentName: 'Cahyo Nugroho', nim: '211012340003', status: 'DISCONNECTED',
    remainingSec: null, tabSwitches: 1, fullscreenExits: 0, ipAddress: '10.10.1.25',
    deviceFingerprint: 'edge-win-03', lastSeenAt: now, lastAnswerAt: now, startedAt: now, submittedAt: null,
  },
  {
    attemptId: 'a4', studentName: 'Dewi Lestari', nim: '211012340004', status: 'SUBMITTED',
    remainingSec: null, tabSwitches: 0, fullscreenExits: 2, ipAddress: '10.10.1.26',
    deviceFingerprint: 'chrome-win-04', lastSeenAt: now, lastAnswerAt: now, startedAt: now, submittedAt: now,
  },
  {
    attemptId: 'a5', studentName: 'Eka Putra', nim: '211012340005', status: 'ACTIVE',
    remainingSec: 12 * 60, tabSwitches: 3, fullscreenExits: 1, ipAddress: '10.10.1.27',
    deviceFingerprint: 'chrome-win-05', lastSeenAt: now, lastAnswerAt: now, startedAt: now, submittedAt: null,
  },
  {
    attemptId: 'a6', studentName: 'Farah Zahra', nim: '211012340006', status: 'ACTIVE',
    remainingSec: 55 * 60, tabSwitches: 0, fullscreenExits: 0, ipAddress: '10.10.1.28',
    deviceFingerprint: 'firefox-win-06', lastSeenAt: now, lastAnswerAt: now, startedAt: now, submittedAt: null,
  },
]

export default function ProctorPreview() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = MOCK.find((m) => m.attemptId === selectedId) ?? null

  return (
    <main className="container max-w-7xl space-y-10 p-6">
      <header className="space-y-1">
        <h1 className="text-lg font-semibold">Proktor — UI Preview</h1>
        <p className="text-xs text-muted-foreground">
          Data mock — klik kartu untuk membuka detail sheet. Bagian bawah
          menampilkan dashboard live-nya (empty state tanpa koneksi server).
        </p>
      </header>

      <section>
        <h2 className="mb-3 text-sm font-semibold">Grid Peserta (mock)</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {MOCK.map((p) => (
            <ParticipantCard
              key={p.attemptId}
              participant={p}
              selected={p.attemptId === selectedId}
              onSelect={setSelectedId}
            />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold">Dashboard Live (komponen asli)</h2>
        <ProctorDashboard sessionId="preview" title="UTS Algoritma — Lab 1" />
      </section>

      <ParticipantDetailSheet
        attemptId={selectedId}
        participant={selected}
        onClose={() => setSelectedId(null)}
      />
    </main>
  )
}
