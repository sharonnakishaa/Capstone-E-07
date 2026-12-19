import { prisma } from '@/lib/prisma'
import { DUST_RISE, computeDustRise, type DustRise, type DustSample } from '@/lib/dust-core'

// Meneruskan semua fungsi perhitungan debu supaya cukup diimpor dari satu tempat.
export * from '@/lib/dust-core'

// Kolom log yang perlu diambil untuk menghitung kenaikan debu.
const SAMPLE_SELECT = {
  id: true, device_id: true, recorded_at: true, dust_outlet_ugm3: true, fan_duty_percent: true,
} as const

// Mengambil sampel satu alat dalam rentang waktu tertentu dari database.
function samplesBetween(device_id: string, from: Date, to: Date): Promise<DustSample[]> {
  return prisma.sensor_logs.findMany({
    where: { device_id, recorded_at: { gt: from, lte: to } },
    select: SAMPLE_SELECT,
  })
}

// Menghitung kenaikan debu untuk sekumpulan log yang ditampilkan atau diekspor.
export async function dustRiseForLogs(logs: DustSample[]): Promise<Map<string, DustRise>> {
  if (logs.length === 0) return new Map()

  const oldest = new Map<string, number>()
  for (const l of logs) {
    const t = l.recorded_at.getTime()
    const cur = oldest.get(l.device_id)
    if (cur === undefined || t < cur) oldest.set(l.device_id, t)
  }

  const context = await Promise.all(
    [...oldest].map(([device_id, t]) =>
      samplesBetween(device_id, new Date(t - DUST_RISE.window_ms), new Date(t))),
  )
  return computeDustRise(logs, context.flat())
}

// Menghitung kenaikan debu untuk satu sampel terbaru di halaman ringkasan lab.
export async function dustRiseForLatest(sample: DustSample): Promise<DustRise> {
  const t = sample.recorded_at
  const window = await samplesBetween(sample.device_id, new Date(t.getTime() - DUST_RISE.window_ms), t)
  return computeDustRise([sample], window).get(String(sample.id)) ?? { dust_idle_ugm3: null, dust_rise_ugm3: null }
}
