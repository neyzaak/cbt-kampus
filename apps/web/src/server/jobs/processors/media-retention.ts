/**
 * Media retention processor — hapus objek MinIO yang tak lagi dirujuk
 * manapun (orphan; mis. draft yang tak pernah dipublikasi).
 * Cek keputusan referensi: scripts/check-media-retention.ts.
 *
 * Sumber referensi cukup dua kolom:
 *  - QuestionVersion.media          (soal yang tersimpan)
 *  - QuestionDraft.payload["media"] (WIP autosave Editor)
 * Objek jadi kandidat hapus bila TIDAK dirujuk sumber itu DAN umurnya
 * lebih dari 1 hari — hindari balapan dengan editor yang sedang menyimpan
 * media tapi belum sempat autosave.
 *
 * ponytail: pindai full-table dua kolom sekali sehari — aman sampai bank
 * soal puluhan ribu; bila melebar, ganti ke query jsonb yang filter sendiri.
 * S3 mati/terputus: error dicatatan worker logger generik, repeat besok
 * mencoba lagi — bukan UnrecoverableError.
 */
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3'
import { prisma } from '@cbt/db'
import {
  MEDIA_BUCKET,
  mediaKeyFromUrl,
  mediaS3,
} from '../../media'

/** Umur minimum sebelum orphan dianggap aman dicabut. */
export const MEDIA_MIN_AGE_MS = 24 * 60 * 60 * 1000

/** Murni: kumpulkan keys yang dirujuk dari array media (Json DB mentah). */
export function collectReferencedKeys(mediaSources: unknown[]): Set<string> {
  const referenced = new Set<string>()
  const collect = (media: unknown) => {
    if (!Array.isArray(media)) return
    for (const m of media) {
      const url = (m as { url?: unknown } | null)?.url
      if (typeof url === 'string') {
        const key = mediaKeyFromUrl(url)
        if (key) referenced.add(key)
      }
    }
  }
  for (const source of mediaSources) collect(source)
  return referenced
}

export async function processMediaRetention(): Promise<{ deleted: number }> {
  // 1. Kumpulkan semua key yang masih hidup di DB.
  const versions = await prisma.questionVersion.findMany({ select: { media: true } })
  const drafts = await prisma.questionDraft.findMany({ select: { payload: true } })
  const referenced = collectReferencedKeys([
    ...versions.map((v) => v.media),
    ...drafts.map((d) => (d.payload as { media?: unknown } | null)?.media),
  ])

  // 2. Bandingkan dengan isi bucket (paginasi ListObjectsV2).
  const orphans: Array<{ Key: string }> = []
  let token: string | undefined
  do {
    const res = await mediaS3.send(
      new ListObjectsV2Command({ Bucket: MEDIA_BUCKET, ContinuationToken: token }),
    )
    for (const o of res.Contents ?? []) {
      if (!o.Key || !o.LastModified) continue
      if (referenced.has(o.Key)) continue
      if (Date.now() - o.LastModified.getTime() < MEDIA_MIN_AGE_MS) continue
      orphans.push({ Key: o.Key })
    }
    token = res.NextContinuationToken
  } while (token)
  if (orphans.length === 0) return { deleted: 0 }

  // 3. Hapus — DeleteObjects maks 1000 key per panggilan.
  for (let i = 0; i < orphans.length; i += 1000) {
    await mediaS3.send(
      new DeleteObjectsCommand({
        Bucket: MEDIA_BUCKET,
        Delete: { Objects: orphans.slice(i, i + 1000) },
      }),
    )
  }
  console.log(
    `[media-retention] hapus ${orphans.length} objek orphan dari ${MEDIA_BUCKET}`,
  )
  return { deleted: orphans.length }
}

