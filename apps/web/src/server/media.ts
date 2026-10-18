/**
 * Media MinIO (PRD A4.1): satu bucket dev, policy public-read (soal tampil
 * lewat <img>/<audio> tanpa cookie). Upload hanya via /api/media (guru/admin).
 *
 * ponytail: bucket public-read + URL permanen tanpa presign — cukup untuk
 * dev; kalau soal rahasia butuh URL kedaluwarsa, ganti getMediaUrl ke
 * getSignedObjectUrl (satu fungsi). Retensi/pembersihan orban menyusul.
 */
import { PutObjectCommand, S3Client, CreateBucketCommand, GetBucketPolicyCommand, PutBucketPolicyCommand, HeadBucketCommand } from '@aws-sdk/client-s3'

const ENDPOINT = process.env.S3_ENDPOINT ?? 'http://localhost:9000'
const BUCKET = process.env.S3_BUCKET ?? 'cbt-media'
const REGION = 'us-east-1' // MinIO: nilai bebas tapi wajib ada.

const s3 = new S3Client({
  endpoint: ENDPOINT,
  region: REGION,
  forcePathStyle: true, // MinIO: path-style, bukan virtual-host.
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? 'cbtminio',
    secretAccessKey: process.env.S3_SECRET_KEY ?? 'cbtminio_dev_password',
  },
})

/** Buat bucket + policy public-read sekali per proses (cached promise). */
let ensured: Promise<void> | null = null
function ensureBucket(): Promise<void> {
  ensured ??= (async () => {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: BUCKET }))
    } catch {
      await s3.send(new CreateBucketCommand({ Bucket: BUCKET }))
    }
    const publicRead = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${BUCKET}/*`],
        },
      ],
    }
    try {
      await s3.send(new GetBucketPolicyCommand({ Bucket: BUCKET }))
    } catch {
      await s3.send(new PutBucketPolicyCommand({ Bucket: BUCKET, Policy: JSON.stringify(publicRead) }))
    }
  })()
  return ensured
}

/** Simpan buffer; balikan URL publik yang bisa dipakai <img>/<audio>. */
export async function putMedia(file: {
  buffer: Buffer
  contentType: string
  ext: string
  uploaderId: string
}): Promise<{ key: string; url: string; kind: 'IMAGE' | 'AUDIO' | 'VIDEO' }> {
  await ensureBucket()
  const kind = file.contentType.startsWith('image/')
    ? 'IMAGE'
    : file.contentType.startsWith('audio/')
      ? 'AUDIO'
      : 'VIDEO'
  const key = `${file.uploaderId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${file.ext}`
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: file.buffer,
      ContentType: file.contentType,
      // Metadata kecil untuk jejak (retention job menyusul bisa scan ini).
      Metadata: { uploadedby: file.uploaderId },
    }),
  )
  return { key, url: `${ENDPOINT}/${BUCKET}/${key}`, kind }
}

/** Verifikasi URL media milik bucket kita (anti-SSRF saat menyimpan draft). */
export function isOurMediaUrl(url: string): boolean {
  return url.startsWith(`${ENDPOINT}/${BUCKET}/`)
}
