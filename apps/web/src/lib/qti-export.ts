/**
 * Export paket ujian → QTI 2.1 (imsmanifest.xml + assessmentItem/*.xml)
 * untuk import ke LMS (Moodle dkk.). MURNI: tanpa Prisma/Next — route
 * handler membaca DB lalu memanggil buildQtiBundle di sini. Self-check:
 * scripts/qti-check.ts.
 *
 * Pemetaan tipe:
 *   SINGLE_CHOICE/TRUE_FALSE → choiceInteraction (max 1)
 *   MULTIPLE_CHOICE          → choiceInteraction (multi, skor all-or-nothing)
 *   ESSAY                    → extendedTextInteraction (rubrik → modalFeedback)
 *   ORDERING                 → orderInteraction
 *   MATCHING, FILL_BLANK     → extendedTextInteraction + pasangan/jawaban
 *                              di modalFeedback (diperiksa manusia/LMS).
 *
 * ponytail: partial credit (MULTIPLE_CHOICE proporsional, ORDERING Kendall
 * tau) TIDAK dimodelkan — response processing QTI all-or-nothing; nilai
 * autoritatif tetap grader portal. Upgrade: mapResponse penuh per tipe.
 */
import JSZip from 'jszip'

export type QtiOption = { id: string; text: string; side?: 'left' | 'right' }

export type QtiQuestion = {
  id: string
  type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'ESSAY' | 'MATCHING' | 'ORDERING' | 'FILL_BLANK'
  stem: string
  options: QtiOption[]
  answerKey:
    | { optionIds: string[] }
    | { pairs: Record<string, string> }
    | { orderIds: string[] }
    | { answers: string[] }
    | { rubric: string }
  points: number
}

/** Escape teks → aman di XML (entitas numerik). */
function esc(s: string): string {
  return s
    .replace(/&/g, '&#38;')
    .replace(/</g, '&#60;')
    .replace(/>/g, '&#62;')
    .replace(/"/g, '&#34;')
    .replace(/'/g, '&#39;')
}

/** Paragraf sederhana dari stem (baris → <p>). */
function bodyHtml(stem: string): string {
  return stem
    .split(/\n+/)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('')
}

const CHOICE_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** Response processing minimal: benar penuh, salah nol. */
function rpAllOrNothing(points: number): string {
  return `
  <responseProcessing>
    <responseCondition>
      <responseIf>
        <match><variable identifier="RESPONSE"/><correct identifier="RESPONSE"/></match>
        <setOutcomeValue identifier="SCORE"><baseValue baseType="float">${points}</baseValue></setOutcomeValue>
      </responseIf>
      <responseElse>
        <setOutcomeValue identifier="SCORE"><baseValue baseType="float">0</baseValue></setOutcomeValue>
      </responseElse>
    </responseCondition>
  </responseProcessing>`
}

function optText(q: QtiQuestion, id: string): string {
  return q.options.find((o) => o.id === id)?.text ?? id
}

function choiceItem(q: QtiQuestion, multi: boolean): string {
  const opts = q.options
    .map(
      (o, i) =>
        `<simpleChoice identifier="${esc(o.id)}"><p>${CHOICE_LABELS[i]}. ${esc(o.text)}</p></simpleChoice>`,
    )
    .join('\n      ')
  const correct = (q.answerKey as { optionIds: string[] }).optionIds
    .map((id) => `      <value>${esc(id)}</value>`)
    .join('\n')
  return `
  <responseDeclaration identifier="RESPONSE" cardinality="${multi ? 'multiple' : 'single'}" baseType="identifier">
    <correctResponse>
${correct}
    </correctResponse>
  </responseDeclaration>
  <outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"/>
  <itemBody>
    ${bodyHtml(q.stem)}
    <choiceInteraction responseIdentifier="RESPONSE" shuffle="false" maxChoices="${multi ? 0 : 1}">
      ${opts}
    </choiceInteraction>
  </itemBody>
${rpAllOrNothing(q.points)}`
}

function orderingItem(q: QtiQuestion): string {
  const correct = (q.answerKey as { orderIds: string[] }).orderIds
  const opts = q.options
    .map((o) => `<simpleChoice identifier="${esc(o.id)}"><p>${esc(o.text)}</p></simpleChoice>`)
    .join('\n      ')
  const values = correct.map((id) => `      <value>${esc(id)}</value>`).join('\n')
  return `
  <responseDeclaration identifier="RESPONSE" cardinality="ordered" baseType="identifier">
    <correctResponse>
${values}
    </correctResponse>
  </responseDeclaration>
  <outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"/>
  <itemBody>
    ${bodyHtml(q.stem)}
    <orderInteraction responseIdentifier="RESPONSE" shuffle="false">
      ${opts}
    </orderInteraction>
  </itemBody>
${rpAllOrNothing(q.points)}`
}

/** ESSAY asli + fallback MATCHING/FILL_BLANK: kunci ditempel sebagai catatan pemeriksa. */
function openEndedItem(q: QtiQuestion): string {
  const key = q.answerKey as { rubric?: string; answers?: string[]; pairs?: Record<string, string> }
  const note =
    key.rubric ??
    key.answers?.join(', ') ??
    Object.entries(key.pairs ?? {})
      .map(([l, r]) => `${optText(q, l)} → ${optText(q, r)}`)
      .join('; ')
  return `
  <responseDeclaration identifier="RESPONSE" cardinality="single" baseType="string"/>
  <outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"/>
  <itemBody>
    ${bodyHtml(q.stem)}
    <extendedTextInteraction responseIdentifier="RESPONSE" expectedLength="2000"/>
  </itemBody>
  <modalFeedback outcomeIdentifier="FEEDBACK" identifier="KEY">
    <p>Kunci/rubrik (untuk pemeriksa): ${esc(note ?? '')}</p>
  </modalFeedback>`
}

export function buildItemXml(q: QtiQuestion): string {
  const identifier = `item-${q.id}`
  const title = q.stem.slice(0, 60).replace(/\s+/g, ' ')
  let body: string
  if (q.type === 'SINGLE_CHOICE' || q.type === 'TRUE_FALSE') body = choiceItem(q, false)
  else if (q.type === 'MULTIPLE_CHOICE') body = choiceItem(q, true)
  else if (q.type === 'ORDERING') body = orderingItem(q)
  else body = openEndedItem(q) // ESSAY + fallback MATCHING/FILL_BLANK
  return `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="${identifier}" title="${esc(title)}" adaptive="false" timeDependent="false">${body}
</qti-assessment-item>
`
}

function manifest(files: string[]): string {
  const resources = files.map((f) => `    <file href="${esc(f)}"/>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="cbt-kampus-export" xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <organizations/>
  <resources>
    <resource identifier="qti-items" type="imsqti_item_xmlv2p1">
${resources}
    </resource>
  </resources>
</manifest>
`
}

/** Rangkai zip QTI: imsmanifest.xml + items/item-<id>.xml per soal. */
export async function buildQtiBundle(
  title: string,
  questions: QtiQuestion[],
): Promise<Blob> {
  const zip = new JSZip()
  const fileNames: string[] = []
  const folder = zip.folder('items')!
  for (const q of questions) {
    const name = `item-${q.id}.xml`
    folder.file(name, buildItemXml(q))
    fileNames.push(`items/${name}`)
  }
  zip.file('imsmanifest.xml', manifest(fileNames))
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
}
