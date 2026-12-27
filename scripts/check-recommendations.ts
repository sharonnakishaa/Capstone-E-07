import {
  RECOMMENDATION, deviceHealth, driftRecommendations, filterRecommendations, filterSummary, idleMedian,
  residueRecommendation, sortRecommendations,
  type DriftInput, type FilterInput, type Recommendation, type ResidueInput,
} from '../lib/recommendations-core'

// Penghitung uji yang gagal dan fungsi untuk membandingkan hasil dengan nilai yang diharapkan.
let failed = 0
function check(name: string, actual: unknown, expected: unknown) {
  const ok = Object.is(actual, expected)
  if (!ok) failed++
  console.log(`${ok ? 'OK   ' : 'GAGAL'} ${name}: ${String(actual)}${ok ? '' : ` (harusnya ${String(expected)})`}`)
}

// Mengubah daftar rekomendasi menjadi daftar kodenya supaya mudah dibandingkan.
const codes = (recs: Recommendation[]) => recs.map(r => r.code).join(',')

// Pembuat masukan filter, pencemar tersisa, dan pergeseran sensor untuk pengujian.
const INSTALLED = new Date(Date.UTC(2026, 11, 1, 2, 0, 0))
const filter = (runtime_hours: number | null, dust_accum_ugm3h: number | null = null, installed_at: Date | null = INSTALLED): FilterInput => ({
  installed_at, runtime_hours, dust_accum_ugm3h, dust_accum_approx: false,
})
const residue = (aman: number, waspada: number, berbahaya: number, avg_duty_percent: number, online = true): ResidueInput => ({
  online,
  samples: aman + waspada + berbahaya,
  not_aman_samples: waspada + berbahaya,
  berbahaya_samples: berbahaya,
  avg_duty_percent,
  inlet_distance_cm: 5,
})
const drift = (ref_baseline_ppb: number | null, baselines: number[], ref_idle_dust_ugm3: number | null = null, idle_dust_24h_ugm3: number | null = null): DriftInput => ({
  ref_baseline_ppb,
  daily_baselines: baselines.map((median_ppb, i) => ({ day: `2026-12-${String(20 + i).padStart(2, '0')}`, median_ppb })),
  ref_idle_dust_ugm3,
  idle_dust_24h_ugm3,
  warmup_sec: 45,
})

// Uji rekomendasi filter dari jam operasi dan akumulasi debu.
check('205 jam', codes(filterRecommendations(filter(205))), 'filter_replace')
check('185 jam', codes(filterRecommendations(filter(185))), 'filter_prepare')
check('50 jam & akumulasi 2600', codes(filterRecommendations(filter(50, 2600))), 'filter_replace')
check('jam null & akumulasi null', codes(filterRecommendations(filter(null, null))), '')
check('filter_installed_at kosong', codes(filterRecommendations(filter(null, null, null))), 'filter_install_unknown')
check('100 jam & akumulasi 1000', codes(filterRecommendations(filter(100, 1000))), '')
check('tepat 90% (180 jam)', codes(filterRecommendations(filter(180))), 'filter_prepare')
check('alasan filter_replace', filterRecommendations(filter(205, 1980))[0].reason,
  'Kipas sudah menyala 205 jam (batas 200 jam); akumulasi debu 1.980 dari 2.500 µg/m³·jam.')
check('usage_percent 185 jam & akumulasi 500', filterSummary(filter(185, 500)).usage_percent, 92.5)
check('usage_percent kosong', filterSummary(filter(null, null)).usage_percent, null)

// Uji rekomendasi pencemar yang masih tersisa di ruangan.
const residueMid = residueRecommendation(residue(20, 100, 0, 78))
check('100 WASPADA + 20 AMAN, duty 78: kode', residueMid?.code, 'room_residue')
check('100 WASPADA + 20 AMAN, duty 78: tingkat', residueMid?.severity, 'sedang')
check('alasan room_residue', residueMid?.reason,
  'Status belum kembali Aman selama 10 menit walaupun kipas rata-rata berputar 78%.')
check('70 BERBAHAYA + 30 WASPADA + 20 AMAN: tingkat', residueRecommendation(residue(20, 30, 70, 78))?.severity, 'tinggi')
check('100 WASPADA + 20 AMAN, duty 40', residueRecommendation(residue(20, 100, 0, 40)), null)
check('hanya 50 sampel', residueRecommendation(residue(0, 50, 0, 78)), null)
check('alat offline', residueRecommendation(residue(20, 100, 0, 78, false)), null)

// Uji pergeseran baseline TVOC dari acuan awal.
check('acuan 240, 480/510/495', codes(driftRecommendations(drift(240, [480, 510, 495]))), 'sensor_baseline_drift')
check('acuan 240, 480/250/495', codes(driftRecommendations(drift(240, [480, 250, 495]))), '')
check('acuan 240, hanya 2 hari', codes(driftRecommendations(drift(240, [480, 510]))), '')
check('acuan 500, 250/260/270 (turun)', codes(driftRecommendations(drift(500, [250, 260, 270]))), 'sensor_baseline_drift')
check('acuan 240, 480/510/20 (arah beda)', codes(driftRecommendations(drift(240, [480, 510, 20]))), '')
check('acuan kosong', codes(driftRecommendations(drift(null, [480, 510, 495]))), '')

// Uji kenaikan level debu outlet saat kipas diam.
check('debu diam 52,7 → 70', codes(driftRecommendations(drift(null, [], 52.7, 70))), 'sensor_idle_dust_drift')
check('debu diam 52,7 → 60', codes(driftRecommendations(drift(null, [], 52.7, 60))), '')
check('median diam 119 sampel', idleMedian(52.7, RECOMMENDATION.idle_min_samples - 1), null)
check('median diam 120 sampel', idleMedian(52.7, RECOMMENDATION.idle_min_samples), 52.7)

// Uji kondisi alat dari kumpulan rekomendasi.
const residueHigh = residueRecommendation(residue(20, 30, 70, 78))!
check('health: residue tinggi saja', deviceHealth([residueHigh]), 'baik')
check('health: filter_prepare', deviceHealth(filterRecommendations(filter(185))), 'perhatian')
check('health: filter_replace', deviceHealth(filterRecommendations(filter(205))), 'tindakan')
check('health: filter_install_unknown', deviceHealth(filterRecommendations(filter(null, null, null))), 'baik')
check('health: drift baseline', deviceHealth(driftRecommendations(drift(240, [480, 510, 495]))), 'perhatian')

// Uji urutan rekomendasi dari tinggi, sedang, lalu info.
const mixed = [
  ...filterRecommendations(filter(null, null, null)),
  ...driftRecommendations(drift(240, [480, 510, 495])),
  residueHigh,
]
check('urutan tinggi → sedang → info', sortRecommendations(mixed).map(r => r.severity).join(','), 'tinggi,sedang,info')

// Menampilkan hasil akhir dan keluar dengan tanda gagal kalau ada uji yang gagal.
console.log(failed === 0 ? '\nSemua uji lolos.' : `\n${failed} uji gagal.`)
process.exit(failed === 0 ? 0 : 1)
