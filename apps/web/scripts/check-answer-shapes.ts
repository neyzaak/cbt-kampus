/**
 * Cek cepat kontrak bentuk jawaban per tipe (assert-based, tanpa framework).
 * Jalur: pnpm --filter web check:answer-shapes — gagal jika bentuk player
 * & validasi server saling lepas.
 */
import assert from 'node:assert/strict'
import { answerValueSchema } from '../src/lib/answer-shapes'

// id opsi fiktif yang melewati batas bentuk
const id = 'op_test'
const longId = 'x'.repeat(129)

assert.deepEqual(
  Object.keys(answerValueSchema).sort(),
  ['ESSAY', 'FILL_BLANK', 'MATCHING', 'MULTIPLE_CHOICE', 'ORDERING', 'SINGLE_CHOICE', 'TRUE_FALSE'],
)

// --- valid: bentuk yang player kirim -----------------------------------------
assert.ok(answerValueSchema.SINGLE_CHOICE!.safeParse([id]).success)
assert.ok(answerValueSchema.TRUE_FALSE!.safeParse([id]).success)
assert.ok(answerValueSchema.MULTIPLE_CHOICE!.safeParse([id, id]).success)
assert.ok(answerValueSchema.ESSAY!.safeParse('uraian panjang…').success)
assert.ok(answerValueSchema.MATCHING!.safeParse({ l1: 'r1' }).success)
assert.ok(answerValueSchema.MATCHING!.safeParse({}).success) // belum dijawab
assert.ok(answerValueSchema.ORDERING!.safeParse([id, id]).success)
assert.ok(answerValueSchema.FILL_BLANK!.safeParse(['a', 'b']).success)
// null = dilihat tapi belum dijawab — semua tipe
for (const t of Object.keys(answerValueSchema)) {
  assert.ok(answerValueSchema[t]!.safeParse(null).success, `${t} harus terima null`)
}

// --- invalid: blob /.JSON buatan klien yang harus ditolak --------------------
for (const t of Object.keys(answerValueSchema).filter((k) => k !== 'MATCHING')) {
  assert.ok(!answerValueSchema[t]!.safeParse({ inject: 'x' }).success, `${t} harus tolak objek`)
  assert.ok(!answerValueSchema[t]!.safeParse(42).success, `${t} harus tolak angka`)
}
assert.ok(!answerValueSchema.MATCHING!.safeParse({ l1: {} }).success) // nilai harus string
assert.ok(!answerValueSchema.MATCHING!.safeParse({ [longId]: 'r' }).success) // kunci kepanjangan
assert.ok(!answerValueSchema.SINGLE_CHOICE!.safeParse('op_1').success) // harus array
assert.ok(!answerValueSchema.ESSAY!.safeParse('x'.repeat(20_001)).success) // blob teks
assert.ok(!answerValueSchema.SINGLE_CHOICE!.safeParse([longId]).success) // id kepanjangan
assert.ok(
  !answerValueSchema.MULTIPLE_CHOICE!.safeParse(Array(65).fill(id)).success, // >64 opsi
)

console.log('answer-shapes: OK')
