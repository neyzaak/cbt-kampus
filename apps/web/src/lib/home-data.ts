// DATA CONTOH - ganti dengan data asli nanti.
// Semua judul, penulis, angka, dan tautan di file ini adalah placeholder
// untuk membangun tampilan homepage saja.

export type Publication = {
  id: string
  title: string
  authors: string
  year: number
  category: string
  type: string
  access: string
  format: string
  downloads: string
  color: 'blue' | 'teal' | 'amber' | 'violet' | 'rose' | 'sky'
}

export const publications: Publication[] = [
  {
    id: 'p1',
    title: 'Algoritma & Struktur Data: Implementasi Python & C++',
    authors: 'Prof. Dr. Santoso, M.Kom.',
    year: 2020,
    category: 'Info Publikasi Ilmiah',
    type: 'Buku Teks',
    access: 'Open Access',
    format: 'PDF · 11,5 MB',
    downloads: '3.470 unduhan',
    color: 'blue',
  },
  {
    id: 'p2',
    title: 'Hukum Tata Negara & Dinamika Konstitusi Indonesia Pasca-Reformasi',
    authors: 'Dr. H. Sutan Adam, S.H., M.H.',
    year: 2021,
    category: 'Info Publikasi Ilmiah',
    type: 'Buku Teks',
    access: 'Open Access',
    format: 'PDF · 7,8 MB',
    downloads: '3.290 unduhan',
    color: 'sky',
  },
  {
    id: 'p3',
    title: 'Prinsip Desain Modular & Terapi Genetik Terkini',
    authors: 'Prof. Dr. dr. Sutardi, Sp.A(K).',
    year: 2024,
    category: 'Info Publikasi Ilmiah',
    type: 'Jurnal Ilmiah',
    access: 'Open Access',
    format: 'PDF · 11,5 MB',
    downloads: '2.940 unduhan',
    color: 'teal',
  },
  {
    id: 'p4',
    title: 'Metodologi & Analisis Kualitatif yang Melandasi Riset',
    authors: 'Dr. Langeng Sotya, M.T., Ph.D.',
    year: 2023,
    category: 'Buku Teks Lengkap & Languid',
    type: 'Buku Teks',
    access: 'Terakreditasi',
    format: 'PDF · 13,1 MB',
    downloads: '3.170 unduhan',
    color: 'amber',
  },
  {
    id: 'p5',
    title: 'Studi Semiotika & Filologi Naskah Kuno Nusantara',
    authors: 'Dr. Hamka Adiwijaya, M.Hum.',
    year: 2022,
    category: 'Jurnal & Karya Tulis Pilihan',
    type: 'Jurnal Ilmiah',
    access: 'Open Access',
    format: 'PDF · 6,3 MB',
    downloads: '1.930 unduhan',
    color: 'violet',
  },
  {
    id: 'p6',
    title: 'Kerangka Bayesian & Transformasi Ekonomi Digital Nusantara',
    authors: 'Dr. Rendi Apriadi, S.Pd., M.Si., Ph.D.',
    year: 2024,
    category: 'Info Publikasi Ilmiah',
    type: 'Jurnal Ilmiah',
    access: 'Mitra Akses',
    format: 'PDF · 11,5 MB',
    downloads: '3.660 unduhan',
    color: 'rose',
  },
]

export type Stat = {
  icon: 'fileText' | 'database' | 'globe'
  value: string
  label: string
  sub: string
}

export const stats: Stat[] = [
  { icon: 'fileText', value: '1,2 Juta+', label: 'Rekor & Jurnal', sub: '2.100+ Sumber' },
  { icon: 'database', value: '50TB', label: 'Arsip Digital Tersimpan', sub: 'Pertumbuhan Stabil' },
  { icon: 'globe', value: '10 Ribu', label: 'Koleksi per Universitas Mitra', sub: 'Jangkauan Global' },
]

export type Collection = {
  id: string
  title: string
  description: string
  count: string
  colors: [string, string, string]
}

export const collections: Collection[] = [
  {
    id: 'c1',
    title: 'Koleksi Kedokteran & Kesehatan Masyarakat',
    description:
      'Idola buku patologi klinis, anatomi, kesehatan, dan jurnal medis yang telah melalui kurasi ketat.',
    count: '21,4k Materi',
    colors: ['from-emerald-500/70 to-teal-700/80', 'from-teal-500/70 to-cyan-700/80', 'from-sky-500/70 to-blue-700/80'],
  },
  {
    id: 'c2',
    title: 'Khazanah Nusantara: Hukum & Kesenian Indonesia',
    description:
      'Arsip komprehensif yang mengkaji konstitusi, adat istiadat, dan manifestasi seni pertunjukan.',
    count: '18,1k Materi',
    colors: ['from-amber-500/70 to-orange-700/80', 'from-orange-500/70 to-red-700/80', 'from-rose-500/70 to-pink-700/80'],
  },
  {
    id: 'c3',
    title: 'Teori Informatika, AI & Sains Robotika',
    description:
      'Koleksi machine learning, komputasi kuantum, arsitektur mikroproses, dan model sistem cerdas.',
    count: '12,9k Materi',
    colors: ['from-indigo-500/70 to-violet-700/80', 'from-violet-500/70 to-purple-700/80', 'from-fuchsia-500/70 to-pink-700/80'],
  },
  {
    id: 'c4',
    title: 'Sains Nusantara, Lingkungan & Hukum Bisnis',
    description:
      'Analisis riset manusia, digital, ekologi tropis, serta studi korporasi global & etika korporasi.',
    count: '17,5k Materi',
    colors: ['from-sky-500/70 to-indigo-700/80', 'from-blue-500/70 to-indigo-800/80', 'from-cyan-500/70 to-sky-700/80'],
  },
]

export type CountRow = { label: string; meta?: string; count: string }

export type TaxonomyCard = {
  id: string
  icon: 'library' | 'history' | 'fileStack' | 'building'
  title: string
  description: string
  rows: CountRow[]
  footer?: { label: string; meta: string }
}

export const taxonomy: TaxonomyCard[] = [
  {
    id: 'subjek',
    icon: 'library',
    title: 'Subjek & Bidang Ilmu',
    description: 'Distribusi & statistik akademik terstruktur.',
    rows: [
      { label: 'Ilmu Hukum', count: '2.240' },
      { label: 'Kedokteran', count: '1.890' },
      { label: 'Teknik & Sastra', count: '11.210' },
      { label: 'Manajemen & Bisnis', count: '1.690' },
      { label: 'Ekonomi & Bisnis', count: '11.200' },
    ],
    footer: { label: 'Seluruh Subjek', meta: '120+ Disiplin' },
  },
  {
    id: 'linimasa',
    icon: 'history',
    title: 'Linimasa & Tahun Terbit',
    description: 'Analisis statistik publikasi melalui waktu & kurikulum.',
    rows: [
      { label: 'Periode 2020 — 2024', meta: '86,7% Terindeks', count: '474.320 Rekor' },
      { label: 'Periode 2000 — 2010', meta: 'Era Digitalisasi', count: '203.400 Rekor' },
      { label: 'Periode 1990 — 1999', meta: 'Era Mikrofilm', count: '199.000 Rekor' },
      { label: 'Arsip Nasional Pre-2000', meta: 'Fisik, sebelum digitalisasi', count: '41.300 Rekor' },
    ],
  },
  {
    id: 'tipe',
    icon: 'fileStack',
    title: 'Tipe & Media Naskah',
    description: 'Format distribusi dokumen terindeks.',
    rows: [
      { label: 'Buku Teks & Referensi Mutlak', count: '43.720' },
      { label: 'Artikel Jurnal Penelitian', count: '198.140' },
      { label: 'Tesis, Magister & Disertasi', count: '25.560' },
      { label: 'Makalah Penelitian & Prosiding', count: '51.100' },
      { label: 'Laporan Penelitian Mandiri & Riset', count: '45.130' },
    ],
  },
  {
    id: 'penerbit',
    icon: 'building',
    title: 'Penerbit & Lembaga Penelitian',
    description: 'Asal administrasi, jaringan & dokumentasi.',
    rows: [
      {
        label: 'Pusat Penelitian Kampus (Universitas Perjuangan)',
        meta: 'Penerbit anjungan tematik & riset kolaboratif unggulan.',
        count: '1.420 Subjek',
      },
      {
        label: 'LPPM Lembaga (Penelitian & Pengabdian)',
        meta: 'Arsip laporan riset unggulan, pengabdian masyarakat, dan paten.',
        count: '12.000 Laporan',
      },
      {
        label: 'Pusat Studi Terpadu & Mitra Internasional',
        meta: 'Repositori kerja riset dasar, Q3/Q4, dan riset bersama.',
        count: '4.132 Kerjasama',
      },
    ],
  },
]

export const formatOptions = ['Semua', 'Buku Teks', 'Jurnal & Karya', 'Dokumen & Tesis'] as const

export type FooterColumn = { title: string; links: { label: string; href: string }[] }

export const footerColumns: FooterColumn[] = [
  {
    title: 'Interoperabilitas & Data',
    links: [
      { label: 'Protokol OAI-PMH', href: '#' },
      { label: 'REST API v2 Endpoint', href: '#' },
      { label: 'Skema Metadata Core', href: '#' },
      { label: 'Metrik & Indikator', href: '#' },
    ],
  },
  {
    title: 'Navigasi & Akses',
    links: [
      { label: 'Peta Situs (Sitemap)', href: '#' },
      { label: 'Panduan Pengguna', href: '#' },
      { label: 'Panduan Menulis Naskah', href: '#' },
      { label: 'Hak Cipta & Lisensi', href: '#' },
    ],
  },
  {
    title: 'Layanan & Kontak',
    links: [
      { label: 'Layanan Referensi & Pusat Riset', href: '#' },
      { label: 'Repositori Kampus Nasional', href: '#' },
      { label: 'Telepon: (021) 287-3848', href: '#' },
      { label: 'Nusantara Digital Reference', href: '#' },
    ],
  },
]

export const footerBadges = ['OAI-PMH v2.0 Terkonfigurasi', 'Cql Core Qualified', 'ISSN 2715-2392'] as const
