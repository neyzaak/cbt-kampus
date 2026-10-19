/**
 * GET /api/packages/[packageId]/seb — file konfigurasi Safe Exam Browser
 * (PRD §4.5). Pengampu mengunduh .seb, mahasiswa membukanya di SEB klien;
 * SEB mengunci terminal lalu membuka startURL portal ujian.
 *
 * Gated: pengampu matkul / ADMIN. Format: XML plist (SEB 3.x membaca
 * tanpa kompresi). Semua kunci penguncian di bawah konstan — tak dipetakan
 * dari ExamSettings (kunci aplikasi: skor/review/back-nav adalah gating
 * server, bukan urusan SEB).
 *
 * ponytail: `sendBrowserExamKey` sengaja TIDAK dinyalakan — tanpa verifikasi
 * X-SafeExamBrowser-RequestHash di server flag itu tak menambah keamanan.
 * Nyalakan bareng verifikasinya bila portal perlu memastikan request berasal
 * dari SEB yang membuka config ini.
 */
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { prisma } from '@cbt/db'
import { authOptions } from '@/server/auth'
import { assertCourseAccess } from '@/server/api/guards'
import type { SessionUser } from '@/server/api/context'

/** Bolean/integer/string → node plist. */
const bool = (k: string, v: boolean) => `<key>${k}</key><${v ? 'true' : 'false'}/>`

export async function GET(
  req: Request,
  { params }: { params: Promise<{ packageId: string }> },
) {
  const { packageId } = await params
  const session = await getServerSession(authOptions)
  const user = session?.user as SessionUser | null
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const pkg = await prisma.examPackage.findUnique({
    where: { id: packageId },
    select: {
      courseId: true,
      title: true,
      course: { select: { code: true } },
    },
  })
  if (!pkg) return NextResponse.json({ error: 'Paket tidak ditemukan' }, { status: 404 })
  try {
    await assertCourseAccess(pkg.courseId, user)
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const origin = new URL(req.url).origin
  const startURL = `${origin}/exam`
  const quitURL = `${origin}/login`

  // Kunci penguncian inti SEB. `allowBackNav` tetap urusan player (linkback
  // disekat server-side), `requireFullscreen` dijaga player — SEB kiosk
  // memang penuh. Tidak ada pemetaan dari settings lain: `sebLockdown`/
  // `audioMute` dua hal berbeda, jangan disatukan.
  const entries = [
    '<key>sebMode</key><integer>0</integer>',
    `<key>startURL</key><string>${startURL}</string>`,
    `<key>quitURL</key><string>${quitURL}</string>`,
    bool('allowQuit', true),
    bool('allowReload', true),
    bool('showReloadButton', true),
    bool('allowFind', false),
    bool('allowSpellCheck', false),
    bool('allowScreenCapture', false),
    bool('allowDeveloperConsole', false),
    bool('createNewDesktop', true),
    bool('enableAppSwitcherCheck', true),
    bool('allowNotificationCenter', false),
    `<key>examFullURL</key><string>${startURL}</string>`,
  ]

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  ${entries.join('\n  ')}
</dict>
</plist>`

  const slug = `${pkg.course.code}-${pkg.title}`.toLowerCase().replace(/[^\w-]+/g, '-').slice(0, 60)
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/seb',
      'Content-Disposition': `attachment; filename="${slug}.seb"`,
    },
  })
}
