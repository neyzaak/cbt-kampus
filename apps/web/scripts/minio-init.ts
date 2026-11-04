/**
 * Pengganti service docker "minio-init" (image minio/mc sudah tidak
 * publik di registry manapun — 401). Membuat bucket dev sekali di
 * mesin baru:
 *
 *   pnpm --filter web exec tsx scripts/minio-init.ts
 *
 * Idempotent — bucket yang sudah ada diperlakukan sukses.
 */
import '../src/server/env'
import {
  CreateBucketCommand,
  ListBucketsCommand,
  S3Client,
} from '@aws-sdk/client-s3'

const client = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: 'ap-southeast-1',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY!,
    secretAccessKey: process.env.S3_SECRET_KEY!,
  },
  forcePathStyle: true, // MinIO — bukan virtual-host style AWS
})

async function main() {
  const bucket = process.env.S3_BUCKET ?? 'cbt-media'
  const { Buckets } = await client.send(new ListBucketsCommand({}))
  if (Buckets?.some((b) => b.Name === bucket)) {
    console.log(`bucket "${bucket}" sudah ada — OK`)
    return
  }
  await client.send(new CreateBucketCommand({ Bucket: bucket }))
  console.log(`bucket "${bucket}" dibuat`)
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('GAGAL:', e)
    process.exit(1)
  })
