/**
 * GET /api/rt?sessionId=…[&attemptId=…] — SSE per sesi (+ruang attempt).
 *
 * ponytail: dipilih SSE di atas socket.io — Next route handler bisa
 * streaming tanpa server kedua, cookie NextAuth otomatis, dan arah data
 * yang dibutuhkan (proctor → mahasiswa) memang satu arah. Polling tRPC
 * tetap jalan sebagai jalan darurat.
 *
 * Auth: mahasiswa peserta sesi (attempt miliknya) ATAU pengawas/admin.
 */
import { prisma } from '@cbt/db'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/server/auth'
import { subscribe, type RtEvent } from '@/server/rt'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const session = await getServerSession(authOptions)
  const user = session?.user as { id: string; role: string } | undefined
  if (!user) return new Response('Unauthorized', { status: 401 })

  const params = new URL(req.url).searchParams
  const sessionId = params.get('sessionId') ?? ''
  const attemptId = params.get('attemptId') ?? ''
  if (!/^[\w-]+$/.test(sessionId)) return new Response('Bad sessionId', { status: 400 })
  if (attemptId && !/^[\w-]+$/.test(attemptId)) {
    return new Response('Bad attemptId', { status: 400 })
  }

  const examSession = await prisma.examSession.findUnique({
    where: { id: sessionId },
    select: {
      status: true,
      proctorId: true,
      package: { select: { courseId: true } },
    },
  })
  if (!examSession) return new Response('Not found', { status: 404 })

  // Ruang attempt hanya untuk pemilik attemptnya.
  if (attemptId) {
    if (user.role === 'STUDENT') {
      const mine = await prisma.examAttempt.findFirst({
        where: { id: attemptId, studentId: user.id, sessionId },
        select: { id: true },
      })
      if (!mine) return new Response('Forbidden', { status: 403 })
    }
  } else if (user.role === 'STUDENT') {
    // Harus terdaftar pada mata kuliah paket (gate sama dengan join).
    const enrolled = await prisma.course.findFirst({
      where: {
        id: examSession.package.courseId,
        students: { some: { id: user.id } },
      },
      select: { id: true },
    })
    if (!enrolled) return new Response('Forbidden', { status: 403 })
  } else if (!['PROCTOR', 'ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
    return new Response('Forbidden', { status: 403 })
  }
  // Proktor yang ditugaskan boleh; ADMIN bypass (matriks RBAC).

  const encoder = new TextEncoder()
  const unsubs: Array<() => void> = []
  let ping: ReturnType<typeof setInterval> | null = null

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: RtEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
      }
      // Komentar SSE (baris ":") = keep-alive; proxy tidak menutup.
      ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'))
        } catch {
          // stream sudah tertutup — interval akan dibersihkan di cancel().
        }
      }, 15_000)
      unsubs.push(subscribe(sessionId, send))
      if (attemptId) unsubs.push(subscribe(`attempt:${attemptId}`, send))
      req.signal.addEventListener('abort', () => {
        for (const u of unsubs) u()
        if (ping) clearInterval(ping)
        try {
          controller.close()
        } catch {
          // sudah tertutup.
        }
      })
    },
    cancel() {
      for (const u of unsubs) u()
      if (ping) clearInterval(ping)
    },
  })

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    },
  })
}
