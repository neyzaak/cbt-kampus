/** Bentuk peserta di dashboard proktor (PRD §8.3 + referensi desain). */

export type ParticipantStatus = 'ACTIVE' | 'IDLE' | 'DISCONNECTED' | 'SUBMITTED'

export type DashboardParticipant = {
  attemptId: string
  studentName: string
  nim: string
  status: ParticipantStatus
  remainingSec: number | null
  /** "Kemajuan Soal" — jumlah soal terjawab (dari cache Redis attempt). */
  answeredCount: number
  totalQuestions: number
  /** Posisi soal terakhir yang dibuka peserta, mis. "Posisi: #39". */
  position: number | null
  tabSwitches: number
  fullscreenExits: number
  ipAddress: string | null
  deviceFingerprint: string | null
  lastSeenAt: string | null
  lastAnswerAt: string | null
  startedAt: string
  submittedAt: string | null
}
