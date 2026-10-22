/**
 * Self-check export QTI — jalankan: pnpm --filter web exec tsx scripts/qti-check.ts
 * Bangun bundle dari 6 tipe soal, ekstrak zip, asersi isi XML per tipe.
 */
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { buildQtiBundle, type QtiQuestion } from '../src/lib/qti-export'

const A = 'aaaa1111', B = 'bbbb2222', C = 'cccc3333', D = 'dddd4444'
const questions: QtiQuestion[] = [
  { id: 'q1', type: 'SINGLE_CHOICE', stem: 'Ibu kota Indonesia?', points: 5,
    options: [{ id: A, text: 'Jakarta' }, { id: B, text: 'Bandung' }],
    answerKey: { optionIds: [A] } },
  { id: 'q2', type: 'TRUE_FALSE', stem: 'Bumi bulat', points: 1,
    options: [{ id: A, text: 'Benar' }, { id: B, text: 'Salah' }],
    answerKey: { optionIds: [A] } },
  { id: 'q3', type: 'MULTIPLE_CHOICE', stem: 'Pilih bilangan prima', points: 2,
    options: [{ id: A, text: '2' }, { id: B, text: '3' }, { id: C, text: '4' }, { id: D, text: '5' }],
    answerKey: { optionIds: [A, B, D] } },
  { id: 'q4', type: 'ESSAY', stem: 'Jelaskan fotosintesis', points: 10,
    options: [], answerKey: { rubric: 'Sebutkan klorofil, cahaya, CO2' } },
  { id: 'q5', type: 'ORDERING', stem: 'Urutkan proses', points: 4,
    options: [{ id: A, text: 'Tanam' }, { id: B, text: 'Siram' }, { id: C, text: 'Panen' }],
    answerKey: { orderIds: [A, B, C] } },
  { id: 'q6', type: 'MATCHING', stem: 'Jodohkan negara & ibu kota', points: 3,
    options: [{ id: A, text: 'Indonesia', side: 'left' }, { id: B, text: 'Jepang', side: 'left' }, { id: C, text: 'Tokyo', side: 'right' }, { id: D, text: 'Jakarta', side: 'right' }],
    answerKey: { pairs: { [A]: D, [B]: C } } },
]

async function main() {
const blob = await buildQtiBundle('Uji Paket', questions)
const zip = await JSZip.loadAsync(await blob.arrayBuffer())

const names = Object.keys(zip.files).sort()
assert.ok(names.includes('imsmanifest.xml'), 'manifest ada')
assert.equal(names.filter((n) => n.startsWith('items/') && !zip.files[n].dir).length, 6, '6 item xml')

const man = await zip.file('imsmanifest.xml')!.async('string')
for (const q of questions) assert.ok(man.includes(`items/item-${q.id}.xml`), `manifest memuat ${q.id}`)

// pilihan tunggal: kunci + skor poin
const q1 = await zip.file('items/item-q1.xml')!.async('string')
assert.ok(q1.includes('cardinality="single"') && q1.includes(`>${A}<`), 'SC kunci benar')
assert.ok(q1.includes('<baseValue baseType="float">5</baseValue>'), 'SC skor = points')
assert.ok(!q1.includes('identifier="5"'), 'tak ada replace SCORE yang salah sasaran')

// multi: cardinality multiple + 3 kunci
const q3 = await zip.file('items/item-q3.xml')!.async('string')
assert.ok(q3.includes('cardinality="multiple"'), 'MC multiple')
assert.ok(q3.includes(`>${D}<`), 'MC kunci ketiga masuk')

// ordering: cardinality ordered sesuai urutan kunci
const q5 = await zip.file('items/item-q5.xml')!.async('string')
const pos = [q5.indexOf(`>${A}<`), q5.indexOf(`>${B}<`), q5.indexOf(`>${C}<`)]
assert.ok(pos[0] < pos[1] && pos[1] < pos[2], 'ORDERING urutan kunci terjaga')

// fallback matching: kunci jadi modalFeedback, bukan choice
const q6 = await zip.file('items/item-q6.xml')!.async('string')
assert.ok(q6.includes('extendedTextInteraction'), 'MATCHING → extendedText (fallback)')
assert.ok(q6.includes('modalFeedback'), 'kunci pasangan tampil sebagai catatan pemeriksa')

// escape XML: stem dengan <>& aman
const qe = await buildQtiBundle('x', [{ ...questions[0], id: 'qe', stem: 'A < B & C "D"' }])
const xml = await (await JSZip.loadAsync(await (qe as Blob).arrayBuffer())).file('items/item-qe.xml')!.async('string')
assert.ok(!xml.includes('< B &'), 'stem ter-escape')
assert.ok(xml.includes('&#60; B &#38; C &#34;D&#34;'), 'escape numerik benar')

console.log('qti-check PASS — 8 kelompok asersi.')
}
void main()
