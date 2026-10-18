/**
 * Session sweep — "Sprint-5 sweep" (PRD §4.3, §4.5, §10).
 *
 * Tiga tugas kejujuran wall-clock yang tak bisa dipercayai ke heartbeat
 * klien (klien bisa mati dan tak pernah kembali):
 *
 *  1. Auto-pause: attempt ACTIVE yang presence key-nya mati (hilang dari
 *     Redis `live:*` = offline > 30s) → PAUSED, sisa waktu dibekukan.
 *  2. Auto-submit: attempt melewati deadline (endsAt) + grace period sesi
 *     tanpa submit → ditutup server via jalur yang SAMA dengan submit
 *     mahasiswa (close → grade → webhook → cache flip), lalu AUTO_GRACE.
 *  3. Akhiri sesi: sesi ACTIVE yang window-nya (+grace) lewat → ENDED.
 *
 * Idempotent by construction: kondisi status menutup celah double-run
 * (dua worker, retry scheduler). Semua angka pulang untuk logging.
 */
import { AttemptEventType, prisma } from '@cbt/db'
import { keys, redis } from './redis'
import { gradeAttempt } from './grading'
import { dispatchSiakadWebhook } from './jobs/queue'

/** Batas wajar per putaran sweep; sistem yang lebih besar memecah page. */
const SWEEP_LIMIT = 300

export type SweepCounts = {
  activated: number
  paused: number
  autoSubmitted: number
  sessionsEnded: number
}

export async function runSweep(): Promise<SweepCounts> {
  const counts: SweepCounts = { activated: 0, paused: 0, autoSubmitted: 0, sessionsEnded: 0 }
  const now = new Date()

  // 0. Aktivasi sesi berulang: SCHEDULED yang window-nya mulai -> ACTIVE.
  //    (Jadwal berulang lahir SCHEDULED; tanpa ini mahasiswa tak bisa join.)
  const act = await prisma.examSession.updateMany({
    where: { status: 'SCHEDULED', schedule: { startAt: { lte: now } } },
    data: { status: 'ACTIVE', startedAt: now },
  })
  counts.activated = act.count


  // ── 1. Auto-pause attempt yanghilang tanpa kabar ─────────────────────────
  const actives = await prisma.examAttempt.findMany({
    where: { status: 'ACTIVE', endsAt: { gt: now } },
    select: { id: true, endsAt: true },
    take: SWEEP_LIMIT,
  })
  if (actives.length > 0) {
    const pipe = redis.multi()
    for (const a of actives) pipe.exists(keys.live(a.id))
    const res = await pipe.exec()
    const alive = new Set<string>()
    res?.forEach(([err, n], i) => {
      if (!err && Number(n) > 0) alive.add(actives[i].id)
    })

    for (const a of actives) {
      if (alive.has(a.id)) continue
      const remainingSec = Math.max(0, Math.round((a.endsAt.getTime() - now.getTime()) / 1000))
      await prisma.examAttempt.update({
        where: { id: a.id },
        data: { status: 'PAUSED' },
      })
      await prisma.heartbeat.create({
        data: {
          attemptId: a.id,
          eventType: AttemptEventType.PAUSED,
          metadata: { reason: 'auto-offline-sweep' },
        },
      })
      await redis.hset(keys.attempt(a.id), {
        status: 'PAUSED',
        // ponytail: sweep tak tahu berapa lama absennya (tolerance-refund
        // hanya dijalankan heartbeat). Sisa dibekukan pada *sekarang* —
        // sedikit melimpah; refund presisi saat klien kembali alive (resume).
        pausedRemainingSec: String(remainingSec),
      })
      counts.paused++
    }
  }

  // ── 2. Auto-submit lewat deadline + grace (AUTO_GRACE) ──────────────────
  const stale = await prisma.examAttempt.findMany({
    where: { status: { in: ['ACTIVE', 'PAUSED'] }, endsAt: { lt: now } },
    include: { session: { select: { schedule: { select: { gracePeriodMin: true } } } } },
    take: SWEEP_LIMIT * 2,
  })
  for (const a of stale) {
    const graceMs = a.session.schedule.gracePeriodMin * 60_000
    if (now.getTime() <= a.endsAt.getTime() + graceMs) continue
    // Jalur identik submit mahasiswa (exam.submit): tutup dulu, baru nilai.
    await prisma.examAttempt.update({
      where: { id: a.id },
      data: {
        status: 'SUBMITTED',
        submittedAt: now,
        submittedVia: 'AUTO_GRACE',
      },
    })
    const { score, breakdown } = await gradeAttempt(a.id)
    if (breakdown.every((e) => e.earned != null)) void dispatchSiakadWebhook(a.id)
    await redis.hset(keys.attempt(a.id), { status: 'SUBMITTED' })
    await redis.del(keys.live(a.id))
    await prisma.heartbeat.create({
      data: {
        attemptId: a.id,
        eventType: AttemptEventType.FORCE_SUBMITTED,
        metadata: { reason: 'auto-grace-sweep', score },
      },
    })
    await prisma.auditLog.create({
      data: {
        userId: a.studentId,
        action: 'EXAM.SUBMITTED.AUTOGRADE',
        entityType: 'ExamAttempt',
        entityId: a.id,
        diff: { score, reason: 'deadline-grace-passed' },
      },
    })
    counts.autoSubmitted++
  }

  // ── 3. Tutup sesi yang window-nya (+grace) lewat ─────────────────────────
  const openSessions = await prisma.examSession.findMany({
    where: { status: 'ACTIVE' },
    include: { schedule: { select: { endAt: true, gracePeriodMin: true } } },
    take: SWEEP_LIMIT,
  })
  for (const s of openSessions) {
    const deadline = new Date(
      s.schedule.endAt.getTime() + s.schedule.gracePeriodMin * 60_000,
    )
    if (now <= deadline) continue
    await prisma.examSession.update({
      where: { id: s.id },
      data: { status: 'ENDED', endedAt: now },
    })
    counts.sessionsEnded++
  }

  return counts
}
