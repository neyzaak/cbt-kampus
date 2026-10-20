/**
 * POST /api/media — unggah satu berkas media soal (multipart/form-data).
 * Role: LECTURER/ADMIN/SUPER_ADMIN. Batas 5 MB, hanya image/audio/video.
 * ponytail: simpan lalu balikan URL publik bucket; objek orphan dari draft
 * yang tak pernah dipublikasi dibersihkan harian oleh job media-sweep.
 */
import { getServerSession } from 'next-auth'
import { authOptions } from '@/server/auth'
import { putMedia } from '@/server/media'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 5 * 1024 * 1024
const EXT_OK: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'video/mp4': 'mp4',
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  const role = session?.user?.role as string | undefined
  if (!session?.user || !['LECTURER', 'ADMIN', 'SUPER_ADMIN'].includes(role ?? '')) {
    return new Response('Unauthorized', { status: 401 })
  }

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return new Response('Field "file" wajib', { status: 400 })
  if (file.size > MAX_BYTES) return new Response('Maksimal 5 MB', { status: 413 })

  const ext = EXT_OK[file.type]
  if (!ext) return new Response(`Tipe tidak didukung: ${file.type || 'unknown'}`, { status: 415 })

  const buffer = Buffer.from(await file.arrayBuffer())
  try {
    const saved = await putMedia({
      buffer,
      contentType: file.type,
      ext,
      uploaderId: session.user.id,
    })
    return Response.json(saved)
  } catch (e) {
    return new Response(
      `Gagal menyimpan media: ${e instanceof Error ? e.message : 'unknown'}`,
      { status: 502 },
    )
  }
}
