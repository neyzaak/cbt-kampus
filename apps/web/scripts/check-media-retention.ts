/**
 * Cek cepat keputusan retensi media (assert, tanpa prisma/S3):
 *   pnpm --filter web check:media-retention
 */
import assert from 'node:assert/strict'
import { collectReferencedKeys } from '../src/server/jobs/processors/media-retention'

const EP = 'http://localhost:9000'
const BUCKET = 'cbt-media'

// Pola pemanggilan aktual processor: setiap sumber SUDAH jadi array media
// (versions.map(v => v.media), drafts.map(d => payload?.media)).
const sources = [
  // QuestionVersion.media shape
  [{ kind: 'IMAGE', url: `${EP}/${BUCKET}/u1/123-abc.png`, alt: 'x' }],
  // QuestionDraft.payload["media"] shape (WIP) — langsung array-nya
  [{ kind: 'AUDIO', url: `${EP}/${BUCKET}/u2/9-clip.mp3` }],
  // bentuk basi / asing harus dilirik
  [{ kind: 'IMAGE', url: 'https://evil.example.com/others/x.png' }], // bukan milik kita
  { nope: true },
  'bukan-array',
  null,
]
const refs = collectReferencedKeys(sources)
assert.deepEqual([...refs].sort(), [`u1/123-abc.png`, `u2/9-clip.mp3`])

assert.deepEqual(collectReferencedKeys([]), new Set())
assert.deepEqual(collectReferencedKeys([{ media: [{ url: 42 }] }]), new Set())

console.log('media-retention: OK')
