import { DUST_RISE } from './dust-core'

// Batas dan ambang aturan rekomendasi, berupa pengaturan awal yang bisa disesuaikan.
export const RECOMMENDATION = {
  filter_life_hours:     200,
  filter_dust_accum_max: 2500,
  filter_warn_ratio:     0.9,
  residue_window_min:    10,
  residue_min_samples:   60,
  residue_bad_share:     0.8,
  residue_danger_share:  0.5,
  residue_min_duty:      50,
  ref_window_hours:      72,
  drift_days:            3,
  baseline_drift_ppb:    200,
  idle_dust_drift_ugm3:  15,
  idle_duty_max:         DUST_RISE.idle_duty_max,
  idle_min_samples:      120,
  cache_ms:              60_000,
}

// Kategori, tingkat, dan kondisi alat yang dipakai rekomendasi.
export type RecommendationCategory = 'filter' | 'ruangan' | 'perawatan'
export type RecommendationSeverity = 'tinggi' | 'sedang' | 'info'
export type DeviceHealth = 'baik' | 'perhatian' | 'tindakan'

// Satu rekomendasi tindakan yang dikirim ke halaman.
export interface Recommendation {
  code: string
  category: RecommendationCategory
  severity: RecommendationSeverity
  title: string
  reason: string
  actions: string[]
  data: Record<string, unknown>
}

// Angka hasil kueri yang dibutuhkan untuk menilai filter.
export interface FilterInput {
  installed_at: Date | null
  runtime_hours: number | null
  dust_accum_ugm3h: number | null
  dust_accum_approx: boolean
}

// Ringkasan pemakaian filter yang ditampilkan di halaman.
export interface FilterSummary {
  installed_at: Date | null
  runtime_hours: number | null
  life_hours: number
  dust_accum_ugm3h: number | null
  dust_accum_max: number
  dust_accum_approx: boolean
  usage_percent: number | null
}

// Angka hasil kueri sampel beberapa menit terakhir untuk menilai pencemar yang tersisa di ruangan.
export interface ResidueInput {
  online: boolean
  samples: number
  not_aman_samples: number
  berbahaya_samples: number
  avg_duty_percent: number | null
  inlet_distance_cm: number
}

// Median baseline TVOC satu hari WIB, dengan tanggal berbentuk YYYY-MM-DD.
export interface DailyBaseline {
  day: string
  median_ppb: number
}

// Angka hasil kueri untuk menilai pergeseran sensor dari kondisi awalnya.
export interface DriftInput {
  ref_baseline_ppb: number | null
  daily_baselines: DailyBaseline[]
  ref_idle_dust_ugm3: number | null
  idle_dust_24h_ugm3: number | null
  warmup_sec: number
}

// Urutan tingkat rekomendasi, dari yang paling mendesak.
const SEVERITY_RANK: Record<RecommendationSeverity, number> = { tinggi: 0, sedang: 1, info: 2 }

// Membulatkan angka ke satu desimal.
const round1 = (v: number) => Math.round(v * 10) / 10

// Menulis angka dalam format Indonesia, misalnya 2.500 atau 52,7.
const fmt = (v: number, digits = 0) => v.toLocaleString('id-ID', { maximumFractionDigits: digits })

// Menulis tanggal YYYY-MM-DD menjadi tanggal pendek WIB, misalnya 24 Des.
const fmtDay = (day: string) =>
  new Date(`${day}T12:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })

// Mengambil median debu saat diam kalau sampelnya cukup, atau null kalau belum cukup.
export function idleMedian(median: number | null, samples: number): number | null {
  return median !== null && samples >= RECOMMENDATION.idle_min_samples ? median : null
}

// Menghitung porsi pemakaian filter dari jam operasi dan akumulasi debu, mengabaikan bagian yang kosong.
export function filterUsageRatio(runtimeHours: number | null, dustAccum: number | null): number | null {
  const parts: number[] = []
  if (runtimeHours !== null) parts.push(runtimeHours / RECOMMENDATION.filter_life_hours)
  if (dustAccum !== null) parts.push(dustAccum / RECOMMENDATION.filter_dust_accum_max)
  return parts.length ? Math.max(...parts) : null
}

// Menyusun ringkasan pemakaian filter untuk respons API.
export function filterSummary(input: FilterInput): FilterSummary {
  const ratio = filterUsageRatio(input.runtime_hours, input.dust_accum_ugm3h)
  return {
    installed_at:      input.installed_at,
    runtime_hours:     input.runtime_hours,
    life_hours:        RECOMMENDATION.filter_life_hours,
    dust_accum_ugm3h:  input.dust_accum_ugm3h === null ? null : round1(input.dust_accum_ugm3h),
    dust_accum_max:    RECOMMENDATION.filter_dust_accum_max,
    dust_accum_approx: input.dust_accum_approx,
    usage_percent:     ratio === null ? null : round1(ratio * 100),
  }
}

// Menulis alasan rekomendasi filter dari jam operasi dan akumulasi debu.
function filterReason(input: FilterInput): string {
  const parts: string[] = []
  if (input.runtime_hours !== null) {
    parts.push(`Kipas sudah menyala ${fmt(input.runtime_hours, 1)} jam (batas ${fmt(RECOMMENDATION.filter_life_hours)} jam)`)
  }
  if (input.dust_accum_ugm3h !== null) {
    const approx = input.dust_accum_approx ? ' (perkiraan)' : ''
    parts.push(`akumulasi debu ${fmt(input.dust_accum_ugm3h)} dari ${fmt(RECOMMENDATION.filter_dust_accum_max)} µg/m³·jam${approx}`)
  }
  const text = parts.join('; ')
  return text.charAt(0).toUpperCase() + text.slice(1) + '.'
}

// Menilai apakah filter perlu dicatat, disiapkan penggantinya, atau diganti.
export function filterRecommendations(input: FilterInput): Recommendation[] {
  if (!input.installed_at) {
    return [{
      code: 'filter_install_unknown',
      category: 'filter',
      severity: 'info',
      title: 'Waktu pemasangan filter belum dicatat',
      reason: 'Umur filter tidak bisa dihitung karena waktu pemasangan filter belum dicatat.',
      actions: ['Catat pemasangan filter lewat tombol "Filter diganti…" di Info Perangkat supaya umur filter bisa dihitung.'],
      data: {},
    }]
  }

  const ratio = filterUsageRatio(input.runtime_hours, input.dust_accum_ugm3h)
  if (ratio === null || ratio < RECOMMENDATION.filter_warn_ratio) return []

  const summary = filterSummary(input)
  const data = {
    runtime_hours:     summary.runtime_hours,
    life_hours:        summary.life_hours,
    dust_accum_ugm3h:  summary.dust_accum_ugm3h,
    dust_accum_max:    summary.dust_accum_max,
    dust_accum_approx: summary.dust_accum_approx,
    usage_percent:     summary.usage_percent,
  }

  if (ratio >= 1) {
    return [{
      code: 'filter_replace',
      category: 'filter',
      severity: 'tinggi',
      title: 'Filter perlu diganti',
      reason: filterReason(input),
      actions: [
        'Ganti karbon aktif dan HEPA.',
        'Tekan "Filter diganti…" di Info Perangkat agar penghitung umur filter mulai dari nol.',
        'Tangani filter bekas sebagai limbah B3 laboratorium.',
      ],
      data,
    }]
  }

  return [{
    code: 'filter_prepare',
    category: 'filter',
    severity: 'sedang',
    title: 'Siapkan filter pengganti',
    reason: `${filterReason(input)} Pemakaian filter ${fmt(summary.usage_percent ?? 0, 1)}%.`,
    actions: [
      'Siapkan karbon aktif dan HEPA pengganti.',
      'Ganti filter saat pemakaian mencapai 100%, lalu tekan "Filter diganti…" di Info Perangkat.',
    ],
    data,
  }]
}

// Menilai apakah asap masih tersisa di ruangan walaupun kipas sudah bekerja.
export function residueRecommendation(input: ResidueInput): Recommendation | null {
  if (!input.online || input.samples < RECOMMENDATION.residue_min_samples || input.avg_duty_percent === null) return null

  const badShare = input.not_aman_samples / input.samples
  const dangerShare = input.berbahaya_samples / input.samples
  if (badShare < RECOMMENDATION.residue_bad_share || input.avg_duty_percent < RECOMMENDATION.residue_min_duty) return null

  return {
    code: 'room_residue',
    category: 'ruangan',
    severity: dangerShare >= RECOMMENDATION.residue_danger_share ? 'tinggi' : 'sedang',
    title: 'Asap belum turun walau kipas sudah bekerja',
    reason: `Status belum kembali Aman selama ${fmt(RECOMMENDATION.residue_window_min)} menit walaupun kipas rata-rata berputar ${fmt(input.avg_duty_percent)}%.`,
    actions: [
      'Buka pintu atau jendela ruangan.',
      'Nyalakan exhaust fan ruangan.',
      `Pastikan inlet ±${fmt(input.inlet_distance_cm, 1)} cm dari titik solder dan menghadap sumber asap.`,
      'Jeda menyolder kalau status Berbahaya terus berlanjut.',
    ],
    data: {
      window_min:       RECOMMENDATION.residue_window_min,
      samples:          input.samples,
      not_aman_share:   round1(badShare * 100) / 100,
      berbahaya_share:  round1(dangerShare * 100) / 100,
      avg_duty_percent: round1(input.avg_duty_percent),
    },
  }
}

// Menilai apakah baseline TVOC beberapa hari terakhir bergeser jauh dari kondisi awal, semuanya ke arah yang sama.
function baselineDrift(input: DriftInput): Recommendation | null {
  const ref = input.ref_baseline_ppb
  const n = RECOMMENDATION.drift_days
  if (ref === null || input.daily_baselines.length < n) return null

  const days = [...input.daily_baselines].sort((a, b) => a.day.localeCompare(b.day)).slice(-n)
  const diffs = days.map(d => d.median_ppb - ref)
  const limit = RECOMMENDATION.baseline_drift_ppb
  const allUp = diffs.every(v => v > limit)
  const allDown = diffs.every(v => v < -limit)
  if (!allUp && !allDown) return null

  const values = days.map(d => `${fmt(d.median_ppb)} ppb (${fmtDay(d.day)})`).join(', ')
  return {
    code: 'sensor_baseline_drift',
    category: 'perawatan',
    severity: 'sedang',
    title: 'Baseline sensor TVOC bergeser',
    reason: `Median baseline TVOC ${n} hari terakhir ${allUp ? 'naik' : 'turun'} lebih dari ${fmt(limit)} ppb dari acuan awal ${fmt(ref)} ppb: ${values}.`,
    actions: [
      `Nyalakan alat di udara bersih dan ventilasi ruangan selama ±${fmt(input.warmup_sec)} detik pemanasan.`,
      'Kalau tetap bergeser, bersihkan atau kalibrasi ulang sensor TVOC (SGP30).',
    ],
    data: {
      ref_baseline_ppb: round1(ref),
      threshold_ppb:    limit,
      days: days.map((d, i) => ({ day: d.day, median_ppb: round1(d.median_ppb), diff_ppb: round1(diffs[i]) })),
    },
  }
}

// Menilai apakah debu outlet saat kipas diam naik dari kondisi awal.
function idleDustDrift(input: DriftInput): Recommendation | null {
  const ref = input.ref_idle_dust_ugm3
  const now = input.idle_dust_24h_ugm3
  if (ref === null || now === null) return null

  const rise = now - ref
  if (rise <= RECOMMENDATION.idle_dust_drift_ugm3) return null

  return {
    code: 'sensor_idle_dust_drift',
    category: 'perawatan',
    severity: 'sedang',
    title: 'Debu outlet saat diam naik dari kondisi awal',
    reason: `Median debu outlet saat kipas diam 24 jam terakhir ${fmt(now, 1)} µg/m³, naik ${fmt(rise, 1)} µg/m³ dari acuan awal ${fmt(ref, 1)} µg/m³ (batas ${fmt(RECOMMENDATION.idle_dust_drift_ugm3)} µg/m³).`,
    actions: [
      'Periksa pemasangan HEPA dan celah kebocoran di sekitarnya.',
      'Bersihkan lensa sensor debu GP2Y1014AU0F.',
      'Kalau tetap tinggi, ganti filter.',
    ],
    data: {
      ref_idle_dust_ugm3: round1(ref),
      idle_dust_24h_ugm3: round1(now),
      rise_ugm3:          round1(rise),
      threshold_ugm3:     RECOMMENDATION.idle_dust_drift_ugm3,
    },
  }
}

// Menilai pergeseran baseline TVOC dan level debu diam dari kondisi awal alat.
export function driftRecommendations(input: DriftInput): Recommendation[] {
  return [baselineDrift(input), idleDustDrift(input)].filter((r): r is Recommendation => r !== null)
}

// Menentukan kondisi alat dari rekomendasi filter dan perawatan, tanpa menghitung rekomendasi ruangan.
export function deviceHealth(recs: Recommendation[]): DeviceHealth {
  const own = recs.filter(r => r.category === 'filter' || r.category === 'perawatan')
  if (own.some(r => r.severity === 'tinggi')) return 'tindakan'
  if (own.some(r => r.severity === 'sedang')) return 'perhatian'
  return 'baik'
}

// Mengurutkan rekomendasi dari tingkat tinggi, sedang, lalu info.
export function sortRecommendations(recs: Recommendation[]): Recommendation[] {
  return [...recs].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
}
