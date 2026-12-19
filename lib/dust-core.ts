// Aturan perhitungan nilai diam dan kenaikan debu outlet.
export const DUST_RISE = {
  window_ms:     10 * 60 * 1000,
  idle_duty_max: 30,
  min_idle:      12,
  min_all:       6,
  fallback_pct:  0.2,
}

// Data minimum satu sampel yang dibutuhkan untuk menghitung kenaikan debu.
export interface DustSample {
  id: bigint | string
  device_id: string
  recorded_at: Date
  dust_outlet_ugm3: number | null
  fan_duty_percent: number
}

// Hasil perhitungan nilai diam dan kenaikan debu untuk satu sampel.
export interface DustRise {
  dust_idle_ugm3: number | null
  dust_rise_ugm3: number | null
}

// Membulatkan angka ke satu desimal.
const round1 = (v: number) => Math.round(v * 10) / 10

// Menghitung persentil dari daftar angka yang sudah urut, sama seperti cara PostgreSQL.
export function percentileCont(sorted: number[], p: number): number {
  const pos = p * (sorted.length - 1)
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

// Menghitung nilai diam debu dari sampel saat kipas pelan, atau null kalau datanya belum cukup.
function dustIdleBaseline(window: DustSample[]): number | null {
  const idle: number[] = []
  const all: number[] = []
  for (const s of window) {
    if (s.dust_outlet_ugm3 === null) continue
    all.push(s.dust_outlet_ugm3)
    if (s.fan_duty_percent <= DUST_RISE.idle_duty_max) idle.push(s.dust_outlet_ugm3)
  }
  if (idle.length >= DUST_RISE.min_idle) return percentileCont(idle.sort((a, b) => a - b), 0.5)
  if (all.length >= DUST_RISE.min_all) return percentileCont(all.sort((a, b) => a - b), DUST_RISE.fallback_pct)
  return null
}

// Menghitung kenaikan debu dari nilai debu dan nilai diamnya.
function dustRiseOf(dust: number | null, idle: number | null): DustRise {
  return {
    dust_idle_ugm3: idle === null ? null : round1(idle),
    dust_rise_ugm3: dust === null || idle === null ? null : round1(Math.max(0, dust - idle)),
  }
}

// Menghitung kenaikan debu untuk setiap sampel berdasarkan sampel 10 menit sebelumnya.
export function computeDustRise(targets: DustSample[], context: DustSample[] = []): Map<string, DustRise> {
  const result = new Map<string, DustRise>()
  if (targets.length === 0) return result

  const wanted = new Set(targets.map(s => String(s.id)))

  const byDevice = new Map<string, Map<string, DustSample>>()
  for (const s of [...context, ...targets]) {
    let m = byDevice.get(s.device_id)
    if (!m) byDevice.set(s.device_id, (m = new Map()))
    m.set(String(s.id), s)
  }

  for (const samples of byDevice.values()) {
    const sorted = [...samples.values()].sort((a, b) => a.recorded_at.getTime() - b.recorded_at.getTime())
    const times = sorted.map(s => s.recorded_at.getTime())

    let lo = 0
    let hi = 0
    for (let i = 0; i < sorted.length; i++) {
      const key = String(sorted[i].id)
      if (!wanted.has(key)) continue
      const t = times[i]
      while (hi < sorted.length && times[hi] <= t) hi++
      while (times[lo] <= t - DUST_RISE.window_ms) lo++
      const idle = dustIdleBaseline(sorted.slice(lo, hi))
      result.set(key, dustRiseOf(sorted[i].dust_outlet_ugm3, idle))
    }
  }
  return result
}
