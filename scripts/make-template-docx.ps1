# Generates the DOCX question-import template that the app serves as
# /template-impor-soal.docx (apps/web/public).
#
# Content lives HERE (one plain-text line per paragraph): edit the list below
# and re-run to rebuild the .docx. It writes a minimal OOXML package with
# .NET's ZipArchive - no npm dependency, no Word install needed.
#
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/make-template-docx.ps1
# Verify: pnpm --filter web check:template
#
# NOTE: keep this file ASCII-only (Windows PowerShell 5.1 reads .ps1 as ANSI).

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repoRoot = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $repoRoot 'apps\web\public'
$outFile = Join-Path $outDir 'template-impor-soal.docx'

# Baris sebelum soal nomor 1 diabaikan parser -> aman untuk petunjuk.
# Soal 1-4 adalah contoh: pilihan tunggal, jawaban ganda, uraian, benar/salah.
$lines = @(
  'Template Impor Soal - CBT Kampus',
  'Petunjuk (bagian ini tidak ikut terimpor):',
  '- Tulis nomor soal manual: 1. 2. 3. (penomoran otomatis Word tidak terbaca)',
  '- Tulis opsi dengan huruf kecil: a. b. c. d.',
  '- Kunci jawaban: tulis baris "Jawaban: b", atau beri tanda bintang pada opsinya: *b.',
  '- Jawaban ganda: "Jawaban: b, c" (butuh minimal 3 opsi).',
  '- Opsional per soal: "Kesulitan: 3" (1-5), "Tag: kalkulus, turunan", "Bloom: apply".',
  '- Soal uraian: tulis soal tanpa opsi, lalu isi rubriknya setelah "Jawaban:".',
  '- Soal benar/salah: tulis opsi "a. Benar" dan "b. Salah".',
  '- Contoh di bawah: soal 1 pilihan tunggal, soal 2 jawaban ganda, soal 3 uraian, soal 4 benar/salah.',
  '- Hapus keempat contoh di bawah sebelum mengunggah file ini.',
  '1. Hasil dari 2 + 3 x 4 adalah?',
  'a. 10',
  '*b. 14',
  'c. 20',
  'd. 24',
  'Jawaban: b',
  'Kesulitan: 2',
  'Tag: aritmetika, operasi bilangan',
  'Bloom: apply',
  '2. Manakah yang termasuk bilangan prima?',
  'a. 9',
  'b. 7',
  'c. 11',
  'd. 15',
  'Jawaban: b, c',
  '3. Jelaskan perbedaan antara stack dan queue.',
  'Jawaban: Stack bersifat LIFO, queue bersifat FIFO. Skor: 2 lengkap, 1 kurang tepat, 0 salah.',
  '4. Bilangan prima terkecil adalah 2.',
  'a. Benar',
  'b. Salah',
  'Jawaban: a'
)

function ConvertTo-XmlText([string]$text) {
  return $text.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;')
}

$paras = ''
foreach ($line in $lines) {
  $paras += '<w:p><w:r><w:t xml:space="preserve">' + (ConvertTo-XmlText $line) + '</w:t></w:r></w:p>'
}

$contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '</Types>'

$rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '</Relationships>'

$docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>'

$document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
  $paras +
  '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
  '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>' +
  '</w:body></w:document>'

New-Item -ItemType Directory -Force -Path $outDir | Out-Null
if (Test-Path $outFile) { Remove-Item $outFile -Force }

$parts = [ordered]@{
  '[Content_Types].xml'      = $contentTypes
  '_rels/.rels'              = $rels
  'word/document.xml'        = $document
  'word/_rels/document.xml.rels' = $docRels
}

$zip = [System.IO.Compression.ZipFile]::Open($outFile, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($name in $parts.Keys) {
    $entry = $zip.CreateEntry($name)
    $stream = $entry.Open()
    $bytes = (New-Object System.Text.UTF8Encoding($false)).GetBytes($parts[$name])
    $stream.Write($bytes, 0, $bytes.Length)
    $stream.Dispose()
  }
} finally {
  $zip.Dispose()
}

Write-Host ("Wrote " + $outFile + " (" + $lines.Count + " paragraf)")
