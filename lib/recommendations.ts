import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { filterRuntimeHours } from './devices'
import { OFFLINE_AFTER_MS, SAMPLE_INTERVAL_SEC, SENSOR_WARMUP_SEC } from './sensor'
import { WIB_TZ } from './wib'
import {
  RECOMMENDATION, deviceHealth, driftRecommendations, filterRecommendations, filterSummary, idleMedian,
  residueRecommendation, sortRecommendations,
  type DailyBaseline, type DeviceHealth, type FilterSummary, type Recommendation,
} from './recommendations-core'

// Meneruskan aturan dan tipe rekomendasi supaya cukup diimpor dari satu tempat.
export * from './recommendations-core'

// Lama satu jam dalam milidetik dan nama zona waktu WIB untuk kueri SQL.
const HOUR_MS = 3_600_000
const WIB_TZ_SQL = Prisma.raw(`'${WIB_TZ}'`)

// Asal jendela kondisi awal alat.
export type ReferenceSource = 'after_filter_install' | 'earliest_raw'

// Ringkasan kondisi awal alat yang menjadi acuan pemeriksaan sensor.
export interface ReferenceSummary {
  status: 'ready' | 'collecting'
  source: ReferenceSource
  from: Date | null
  to: Date | null
  baseline_ppb: number | null
  idle_dust_ugm3: number | null
}

// Hasil rekomendasi lengkap untuk satu alat.
export interface DeviceRecommendations {
  device_id: string
  generated_at: Date
  health: DeviceHealth
  filter: FilterSummary
  reference: ReferenceSummary
  recommendations: Recommendation[]
}

// Data alat yang dibutuhkan untuk menyusun rekomendasi.
interface DeviceRow {
  id: string
  filter_installed_at: Date | null
  inlet_distance_cm: number
}

// Kolom alat yang perlu diambil dari database.
const DEVICE_SELECT = { id: true, filter_installed_at: true, inlet_distance_cm: true } as const

// Waktu data mentah pertama dan terakhir, serta tanda data sejak pemasangan filter sudah diringkas per jam.
interface RawRangeRow {
  first_after_install: Date | null
  first_raw: Date | null
  last_raw: Date | null
  install_summarized: boolean
}

// Median dan jumlah sampel di jendela kondisi awal, 24 jam terakhir, dan beberapa menit terakhir.
interface StatsRow {
  ref_baseline: number | null
  ref_idle: number | null
  ref_idle_n: number
  day_idle: number | null
  day_idle_n: number
  eval_idle: number | null
  eval_idle_n: number
  recent_n: number
  recent_bad: number
  recent_danger: number
  recent_duty: number | null
}

// Membulatkan angka ke satu desimal, atau null kalau kosong.
const round1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10)

// Mengubah waktu menjadi teks ISO untuk parameter kueri, atau null kalau kosong.
const iso = (d: Date | null) => d?.toISOString() ?? null

// Mengambil waktu data mentah pertama dan terakhir alat, serta apakah data sejak pemasangan filter sudah diringkas per jam.
async function rawRange(d: DeviceRow): Promise<RawRangeRow> {
  const installed = iso(d.filter_installed_at)
  const [row] = await prisma.$queryRaw<RawRangeRow[]>`
    SELECT
      (SELECT MIN(recorded_at) FROM sensor_logs
        WHERE device_id = ${d.id}::uuid AND recorded_at >= ${installed}::timestamptz) AS first_after_install,
      (SELECT MIN(recorded_at) FROM sensor_logs WHERE device_id = ${d.id}::uuid)    AS first_raw,
      (SELECT MAX(recorded_at) FROM sensor_logs WHERE device_id = ${d.id}::uuid)    AS last_raw,
      EXISTS (SELECT 1 FROM sensor_hourly
        WHERE device_id = ${d.id}::uuid
          AND hour_start > ${installed}::timestamptz - interval '1 hour')          AS install_summarized`
  return row
}

// Menentukan awal jendela kondisi awal, yaitu sejak filter dipasang atau sejak data mentah tertua yang masih ada.
function referenceStart(d: DeviceRow, r: RawRangeRow): { source: ReferenceSource; from: Date | null } {
  if (d.filter_installed_at && !r.install_summarized) return { source: 'after_filter_install', from: r.first_after_install }
  return { source: 'earliest_raw', from: r.first_raw }
}

// Menghitung median acuan, median debu diam 24 jam terakhir, dan ringkasan status beberapa menit terakhir.
async function windowStats(deviceId: string, from: Date | null, to: Date | null, now: Date): Promise<StatsRow> {
  const idle = RECOMMENDATION.idle_duty_max
  const dayFrom = new Date(now.getTime() - 24 * HOUR_MS).toISOString()
  const recentFrom = new Date(now.getTime() - RECOMMENDATION.residue_window_min * 60_000).toISOString()
  const [row] = await prisma.$queryRaw<StatsRow[]>`
    WITH ref AS (
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY tvoc_baseline_ppb)                                   AS ref_baseline,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY dust_outlet_ugm3) FILTER (WHERE fan_duty_percent <= ${idle}) AS ref_idle,
             (COUNT(dust_outlet_ugm3) FILTER (WHERE fan_duty_percent <= ${idle}))::int                        AS ref_idle_n
      FROM sensor_logs
      WHERE device_id = ${deviceId}::uuid
        AND recorded_at >= ${iso(from)}::timestamptz AND recorded_at < ${iso(to)}::timestamptz
    ),
    day AS (
      SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY dust_outlet_ugm3) FILTER (WHERE fan_duty_percent <= ${idle}) AS day_idle,
             (COUNT(dust_outlet_ugm3) FILTER (WHERE fan_duty_percent <= ${idle}))::int                        AS day_idle_n,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY dust_outlet_ugm3)
               FILTER (WHERE fan_duty_percent <= ${idle} AND recorded_at >= ${iso(to)}::timestamptz)           AS eval_idle,
             (COUNT(dust_outlet_ugm3)
               FILTER (WHERE fan_duty_percent <= ${idle} AND recorded_at >= ${iso(to)}::timestamptz))::int     AS eval_idle_n
      FROM sensor_logs
      WHERE device_id = ${deviceId}::uuid AND recorded_at > ${dayFrom}::timestamptz
    ),
    recent AS (
      SELECT COUNT(*)::int                                             AS recent_n,
             (COUNT(*) FILTER (WHERE air_status <> 'AMAN'))::int       AS recent_bad,
             (COUNT(*) FILTER (WHERE air_status = 'BERBAHAYA'))::int   AS recent_danger,
             AVG(fan_duty_percent)::float8                             AS recent_duty
      FROM sensor_logs
      WHERE device_id = ${deviceId}::uuid AND recorded_at > ${recentFrom}::timestamptz
    )
    SELECT * FROM ref, day, recent`
  return row
}

// Menjumlahkan kenaikan debu outlet di atas level diam sejak filter dipasang, dalam µg/m³·jam.
async function dustAccumulation(deviceId: string, installedAt: Date, idleRef: number): Promise<{ value: number; approx: boolean }> {
  const installed = installedAt.toISOString()
  const [row] = await prisma.$queryRaw<{ raw_sum: number | null; hourly_sum: number | null }[]>`
    SELECT
      (SELECT SUM(GREATEST(dust_outlet_ugm3 - ${idleRef}::float8, 0))
        FROM sensor_logs
        WHERE device_id = ${deviceId}::uuid AND recorded_at >= ${installed}::timestamptz
          AND fan_duty_percent > 0 AND dust_outlet_ugm3 IS NOT NULL)::float8                    AS raw_sum,
      (SELECT SUM(GREATEST(dust_outlet_avg_ugm3 - ${idleRef}::float8, 0) * fan_running_samples)
        FROM sensor_hourly
        WHERE device_id = ${deviceId}::uuid AND hour_start >= ${installed}::timestamptz)::float8 AS hourly_sum`
  const samples = (row.raw_sum ?? 0) + (row.hourly_sum ?? 0)
  return { value: samples * SAMPLE_INTERVAL_SEC / 3600, approx: row.hourly_sum !== null }
}

// Mengambil median baseline TVOC per hari WIB untuk beberapa hari terakhir yang punya data setelah jendela kondisi awal.
async function dailyBaselines(deviceId: string, after: Date): Promise<DailyBaseline[]> {
  const from = after.toISOString()
  return prisma.$queryRaw<DailyBaseline[]>`
    WITH RECURSIVE days (day_start, n) AS (
      SELECT date_trunc('day', MAX(recorded_at) AT TIME ZONE ${WIB_TZ_SQL}) AT TIME ZONE ${WIB_TZ_SQL}, 1
      FROM sensor_logs
      WHERE device_id = ${deviceId}::uuid AND recorded_at >= ${from}::timestamptz AND tvoc_baseline_ppb IS NOT NULL
      UNION ALL
      SELECT (SELECT date_trunc('day', MAX(s.recorded_at) AT TIME ZONE ${WIB_TZ_SQL}) AT TIME ZONE ${WIB_TZ_SQL}
              FROM sensor_logs s
              WHERE s.device_id = ${deviceId}::uuid AND s.recorded_at >= ${from}::timestamptz
                AND s.recorded_at < d.day_start AND s.tvoc_baseline_ppb IS NOT NULL),
             d.n + 1
      FROM days d
      WHERE d.day_start IS NOT NULL AND d.n < ${RECOMMENDATION.drift_days}
    )
    SELECT to_char(d.day_start AT TIME ZONE ${WIB_TZ_SQL}, 'YYYY-MM-DD') AS day,
           (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY s.tvoc_baseline_ppb)
            FROM sensor_logs s
            WHERE s.device_id = ${deviceId}::uuid
              AND s.recorded_at >= GREATEST(d.day_start, ${from}::timestamptz)
              AND s.recorded_at < d.day_start + interval '1 day')::float8 AS median_ppb
    FROM days d
    WHERE d.day_start IS NOT NULL
    ORDER BY d.day_start`
}

// Menyusun rekomendasi, kondisi alat, ringkasan filter, dan acuan kondisi awal untuk satu alat.
async function evaluate(d: DeviceRow): Promise<DeviceRecommendations> {
  const now = new Date()
  const [range, runtimeHours] = await Promise.all([rawRange(d), filterRuntimeHours(d.id, d.filter_installed_at)])

  const { source, from } = referenceStart(d, range)
  const to = from ? new Date(from.getTime() + RECOMMENDATION.ref_window_hours * HOUR_MS) : null
  const ready = to !== null && range.last_raw !== null && range.last_raw >= to

  const [stats, daily] = await Promise.all([
    windowStats(d.id, from, to, now),
    ready && to ? dailyBaselines(d.id, to) : Promise.resolve([]),
  ])

  const refIdle = idleMedian(stats.ref_idle, stats.ref_idle_n)
  const idleRef = refIdle ?? idleMedian(stats.day_idle, stats.day_idle_n)
  const accum = d.filter_installed_at && idleRef !== null
    ? await dustAccumulation(d.id, d.filter_installed_at, idleRef)
    : null

  const filterInput = {
    installed_at:      d.filter_installed_at,
    runtime_hours:     runtimeHours,
    dust_accum_ugm3h:  accum?.value ?? null,
    dust_accum_approx: accum?.approx ?? false,
  }

  const online = range.last_raw !== null && now.getTime() - range.last_raw.getTime() <= OFFLINE_AFTER_MS
  const residue = residueRecommendation({
    online,
    samples:           stats.recent_n,
    not_aman_samples:  stats.recent_bad,
    berbahaya_samples: stats.recent_danger,
    avg_duty_percent:  stats.recent_duty,
    inlet_distance_cm: d.inlet_distance_cm,
  })

  const drift = ready ? driftRecommendations({
    ref_baseline_ppb:   stats.ref_baseline,
    daily_baselines:    daily,
    ref_idle_dust_ugm3: refIdle,
    idle_dust_24h_ugm3: idleMedian(stats.eval_idle, stats.eval_idle_n),
    warmup_sec:         SENSOR_WARMUP_SEC,
  }) : []

  const recommendations = sortRecommendations([
    ...filterRecommendations(filterInput),
    ...(residue ? [residue] : []),
    ...drift,
  ])

  return {
    device_id: d.id,
    generated_at: now,
    health: deviceHealth(recommendations),
    filter: filterSummary(filterInput),
    reference: {
      status:         ready ? 'ready' : 'collecting',
      source,
      from,
      to,
      baseline_ppb:   round1(stats.ref_baseline),
      idle_dust_ugm3: round1(refIdle),
    },
    recommendations,
  }
}

// Hasil rekomendasi yang disimpan sementara per alat beserta waktu dan data alat saat dihitung.
const cache = new Map<string, { key: string; at: number; result: Promise<DeviceRecommendations> }>()

// Membuat penanda data alat supaya hasil lama tidak dipakai setelah filter atau jarak inlet berubah.
const cacheKey = (d: DeviceRow) => `${d.filter_installed_at?.getTime() ?? ''}|${d.inlet_distance_cm}`

// Mengambil rekomendasi dari simpanan sementara, atau menghitung ulang kalau sudah kedaluwarsa.
function cachedEvaluate(d: DeviceRow): Promise<DeviceRecommendations> {
  const key = cacheKey(d)
  const hit = cache.get(d.id)
  if (hit && hit.key === key && Date.now() - hit.at < RECOMMENDATION.cache_ms) return hit.result

  const result = evaluate(d)
  cache.set(d.id, { key, at: Date.now(), result })
  result.catch(() => { if (cache.get(d.id)?.result === result) cache.delete(d.id) })
  return result
}

// Menghapus rekomendasi tersimpan satu alat supaya dihitung ulang pada permintaan berikutnya.
export function clearRecommendationCache(deviceId: string) {
  cache.delete(deviceId)
}

// Mengambil rekomendasi satu alat, atau null kalau alatnya tidak ditemukan.
export async function recommendationsForDevice(deviceId: string): Promise<DeviceRecommendations | null> {
  const d = await prisma.devices.findUnique({ where: { id: deviceId }, select: DEVICE_SELECT })
  return d ? cachedEvaluate(d) : null
}

// Mengambil rekomendasi semua alat aktif sekaligus.
export async function recommendationsForActiveDevices(): Promise<DeviceRecommendations[]> {
  const devices = await prisma.devices.findMany({
    where: { is_active: true },
    orderBy: { created_at: 'asc' },
    select: DEVICE_SELECT,
  })
  return Promise.all(devices.map(cachedEvaluate))
}
