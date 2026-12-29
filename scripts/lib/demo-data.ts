import { DeviceSimulator, TICK_SEC, type Reading, type Scenario } from './simulation'
import { wibYmd, WIB_OFFSET_MS } from '../../lib/wib'

// Lama satu jam dan satu hari dalam milidetik.
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

// Level debu outlet saat diam yang dihasilkan simulator skenario normal, dipakai untuk menggeser debu ke nilai yang diminta.
const SIM_IDLE_DUST = 8

// Satu baris data mentah simulasi sebelum diberi id alat.
export type DemoLog = Reading & { recorded_at: Date }

// Satu baris ringkasan per jam simulasi sebelum diberi id alat.
export interface DemoHourly {
  hour_start: Date
  samples: number
  fan_running_samples: number
  tvoc_avg_ppb: number
  tvoc_max_ppb: number
  tvoc_raw_max_ppb: number
  dust_outlet_avg_ugm3: number
  dust_outlet_max_ugm3: number
  temperature_avg_celsius: number
  humidity_avg_percent: number
  aman_samples: number
  waspada_samples: number
  berbahaya_samples: number
}

// Rencana satu alat simulasi beserta data dan rekomendasi yang diharapkan.
export interface DemoDevice {
  mac_suffix: string
  device_name: string
  filter_installed_at: Date
  logs: DemoLog[]
  hourly: DemoHourly[]
  expected: string[]
  expected_health: 'baik' | 'perhatian' | 'tindakan'
  note: string
}

// Membulatkan angka ke satu desimal dan membuat derau acak kecil.
const round1 = (v: number) => Math.round(v * 10) / 10
const jitter = (sd: number) => (Math.random() * 2 - 1) * sd

// Membuat data mentah satu sesi alat menyala, digeser supaya baseline TVOC dan debu saat diam mendekati nilai yang diminta.
export function session(start: Date, hours: number, target: { baseline: number; idleDust: number }, scenario: Scenario = 'normal'): DemoLog[] {
  const sim = new DeviceSimulator(scenario)
  const ticks = Math.floor(hours * 3600 / TICK_SEC)
  const rows = Array.from({ length: ticks }, (_, t) => {
    const recorded_at = new Date(start.getTime() + t * TICK_SEC * 1000)
    return { ...sim.step(recorded_at), recorded_at }
  })
  const simBaseline = rows.find(r => r.tvoc_baseline_ppb !== null)?.tvoc_baseline_ppb ?? 0
  const tvocShift = Math.round(target.baseline + jitter(5) - simBaseline)
  const dustShift = target.idleDust - SIM_IDLE_DUST
  return rows.map(r => ({
    ...r,
    tvoc_raw_ppb:      r.tvoc_raw_ppb > 0 ? r.tvoc_raw_ppb + tvocShift : 0,
    tvoc_kalman_ppb:   r.tvoc_kalman_ppb === null ? null : r.tvoc_kalman_ppb + tvocShift,
    tvoc_baseline_ppb: r.tvoc_baseline_ppb === null ? null : r.tvoc_baseline_ppb + tvocShift,
    dust_outlet_ugm3:  round1(Math.max(0, r.dust_outlet_ugm3 + dustShift)),
  }))
}

// Membuat ringkasan per jam untuk sejumlah jam kipas menyala penuh dengan debu outlet rata-rata tertentu.
export function hourlyRun(from: Date, hours: number, dustAvg: number): DemoHourly[] {
  const first = Math.ceil(from.getTime() / HOUR_MS) * HOUR_MS
  return Array.from({ length: hours }, (_, k) => ({
    hour_start:              new Date(first + k * HOUR_MS),
    samples:                 720,
    fan_running_samples:     720,
    tvoc_avg_ppb:            round1(330 + jitter(20)),
    tvoc_max_ppb:            round1(620 + jitter(60)),
    tvoc_raw_max_ppb:        round1(680 + jitter(60)),
    dust_outlet_avg_ugm3:    round1(dustAvg + jitter(0.5)),
    dust_outlet_max_ugm3:    round1(dustAvg + 30 + jitter(5)),
    temperature_avg_celsius: round1(27 + jitter(0.5)),
    humidity_avg_percent:    round1(62 + jitter(2)),
    aman_samples:            520,
    waspada_samples:         160,
    berbahaya_samples:       40,
  }))
}

// Menentukan akhir sesi harian terakhir supaya sesi dua jam tidak melewati tengah malam WIB.
function lastSessionEnd(now: Date, sessionHours: number): Date {
  const end = new Date(now.getTime() - 60_000)
  const start = new Date(end.getTime() - sessionHours * HOUR_MS)
  if (wibYmd(start) === wibYmd(new Date(end.getTime() - 1))) return end
  const wibMidnight = Math.floor((end.getTime() + WIB_OFFSET_MS) / DAY_MS) * DAY_MS - WIB_OFFSET_MS
  return new Date(wibMidnight - 60_000)
}

// Menyusun lima alat simulasi yang masing-masing memicu satu jenis rekomendasi.
export function buildDemoDevices(now: Date): DemoDevice[] {
  const nowMs = now.getTime()
  const normal = { baseline: 240, idleDust: 52 }

  const twelveDaysAgo = new Date(nowMs - 12 * DAY_MS)

  const driftEnd = lastSessionEnd(now, 2)
  const driftStarts = Array.from({ length: 7 }, (_, k) => new Date(driftEnd.getTime() - 2 * HOUR_MS - (6 - k) * DAY_MS))
  const driftTargets = [
    { baseline: 240, idleDust: 52 }, { baseline: 240, idleDust: 52 }, { baseline: 240, idleDust: 52 },
    { baseline: 360, idleDust: 61 },
    { baseline: 480, idleDust: 70 }, { baseline: 480, idleDust: 70 }, { baseline: 480, idleDust: 70 },
  ]

  return [
    {
      mac_suffix: '01',
      device_name: '[SIMULASI] Filter perlu diganti',
      filter_installed_at: twelveDaysAgo,
      hourly: hourlyRun(twelveDaysAgo, 205, 65),
      logs: session(new Date(nowMs - 3 * HOUR_MS), 3, normal),
      expected: ['filter_replace'],
      expected_health: 'tindakan',
      note: 'Filter dipasang 12 hari lalu; 205 jam kipas menyala di ringkasan per jam + 3 jam data mentah normal.',
    },
    {
      mac_suffix: '02',
      device_name: '[SIMULASI] Siapkan filter pengganti',
      filter_installed_at: twelveDaysAgo,
      hourly: hourlyRun(twelveDaysAgo, 185, 65),
      logs: session(new Date(nowMs - 3 * HOUR_MS), 3, normal),
      expected: ['filter_prepare'],
      expected_health: 'perhatian',
      note: 'Filter dipasang 12 hari lalu; 185 jam kipas menyala di ringkasan per jam + 3 jam data mentah normal.',
    },
    {
      mac_suffix: '03',
      device_name: '[SIMULASI] Sensor bergeser',
      filter_installed_at: new Date(driftStarts[0].getTime() - 30 * 60_000),
      hourly: [],
      logs: driftStarts.flatMap((start, k) => session(start, 2, driftTargets[k])),
      expected: ['sensor_baseline_drift', 'sensor_idle_dust_drift'],
      expected_health: 'perhatian',
      note: '2 jam data per hari selama 7 hari; 3 hari pertama baseline ±240 ppb dan debu diam ±52 µg/m³, 3 hari terakhir ±480 ppb dan ±70 µg/m³.',
    },
    {
      mac_suffix: '04',
      device_name: '[SIMULASI] Pencemar tersisa',
      filter_installed_at: now,
      hourly: [],
      logs: [],
      expected: ['room_residue'],
      expected_health: 'baik',
      note: 'Belum ada data. Jalankan simulator skenario residue ±10 menit sampai rekomendasi muncul.',
    },
    {
      mac_suffix: '05',
      device_name: '[SIMULASI] Normal',
      filter_installed_at: new Date(nowMs - 3 * HOUR_MS),
      hourly: [],
      logs: session(new Date(nowMs - 3 * HOUR_MS), 3, normal),
      expected: [],
      expected_health: 'baik',
      note: 'Filter baru; 3 jam data mentah normal.',
    },
  ]
}
