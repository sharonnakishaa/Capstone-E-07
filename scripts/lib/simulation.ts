import { StatusLabel as AirStatus, SAMPLE_INTERVAL_SEC } from '../../lib/sensor'
import { toWibWallClock } from '../../lib/wib'

// Pilihan skenario simulasi alat.
export type Scenario = 'normal' | 'spike' | 'offline' | 'residue'

// Jeda kirim data simulasi, sama dengan alat sungguhan.
export const TICK_SEC = SAMPLE_INTERVAL_SEC

// Salinan pengaturan firmware supaya simulasi berperilaku sama dengan alat sungguhan.
export const FW = {
  DT_S:           1,
  WARMUP_S:       15,
  BASELINE_S:     30,
  PPB_TO_MGM3:    0.002295,
  DT_ON_C:        0.5,
  DT_OFF_C:       0.3,
  TREF_WIN_S:     60,
  TREF_BLOCK_S:   10,
  CSS:            1.54,
  TAU_UP_S:       73,
  TAU_DOWN_S:     37,
  Q:              0.001,
  R:              0.0034,
  X0:             0,
  P0:             0.01,
  HORIZON_STEPS:  5,
  FZ_X_A:         0.3,
  FZ_X_C:         1.0,
  FZ_D_A:        -0.05,
  FZ_D_C:         0.05,
  PWM: { MIN: 0, LOW: 30, MED: 50, HIGH: 75, MAX: 100 },
}

// Tahap kerja firmware, yaitu pemanasan, perekaman udara bersih, lalu berjalan normal.
type Phase = 'WARMUP' | 'BASELINE' | 'RUN'

// Salinan filter Kalman firmware untuk menghaluskan bacaan TVOC.
class FirmwareKalman {
  x = FW.X0
  P = FW.P0
  x5 = FW.X0

  // Menjalankan satu langkah filter Kalman dan mengembalikan perkiraan TVOC baru.
  step(z: number, u: 0 | 1): number {
    const tau = u ? FW.TAU_UP_S : FW.TAU_DOWN_S
    const a   = FW.DT_S / tau
    const tgt = u ? FW.CSS : 0

    const xPred = this.x + a * (tgt - this.x)
    const pPred = (1 - a) * (1 - a) * this.P + FW.Q

    const K = pPred / (pPred + FW.R)
    this.x = xPred + K * (z - xPred)
    this.P = (1 - K) * pPred

    let xf = this.x
    for (let i = 0; i < FW.HORIZON_STEPS; i++) xf = xf + a * (tgt - xf)
    this.x5 = xf

    return this.x
  }
}

// Menghitung keanggotaan rendah, sedang, dan tinggi untuk satu nilai fuzzy.
function threeClasses(v: number, a: number, c: number): [number, number, number] {
  const b = 0.5 * (a + c)
  if (v <= a)  return [1, 0, 0]
  if (v < b)   return [(b - v) / (b - a), (v - a) / (b - a), 0]
  if (v === b) return [0, 1, 0]
  if (v < c)   return [0, (c - v) / (c - b), (v - b) / (c - b)]
  return [0, 0, 1]
}

// Menghitung kecepatan kipas dari tingkat asap dan perubahannya dengan logika fuzzy.
function fuzzyPwm(xHat: number, delta: number): number {
  const P = FW.PWM
  const RULE = [
    [P.MIN,  P.MIN, P.MED ],
    [P.LOW,  P.MED, P.HIGH],
    [P.HIGH, P.MAX, P.MAX ],
  ]
  const mx = threeClasses(xHat, FW.FZ_X_A, FW.FZ_X_C)
  const md = threeClasses(delta, FW.FZ_D_A, FW.FZ_D_C)
  let num = 0, den = 0
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const w = Math.min(mx[i], md[j])
      num += w * RULE[i][j]
      den += w
    }
  }
  return den < 1e-6 ? P.MAX : num / den
}

// Menentukan kelas kualitas udara dari tingkat asap.
function airClass(xHat: number): 0 | 1 | 2 {
  const m = threeClasses(xHat, FW.FZ_X_A, FW.FZ_X_C)
  let k: 0 | 1 | 2 = 0
  if (m[1] >= m[k]) k = 1
  if (m[2] >= m[k]) k = 2
  return k
}

// Status kualitas udara untuk setiap kelas udara.
const AIR_CLASS_STATUS: AirStatus[] = ['AMAN', 'WASPADA', 'BERBAHAYA']

// Keluaran firmware untuk setiap detik.
interface CoreOutput {
  phase: Phase
  u: 0 | 1
  xHat: number
  delta: number
  pwm: number
}

// Salinan logika utama firmware yang mengatur pemanasan, udara bersih acuan, dan kipas.
class FirmwareCore {
  phase: Phase = 'WARMUP'
  tick = 0
  cBasePpb = 0
  tBaseC = 0
  private sumTvoc = 0
  private sumT = 0
  private nBase = 0
  private kf = new FirmwareKalman()
  private tHist: number[] = []
  private tAcc = 0
  private tAccN = 0
  private uState: 0 | 1 = 0

  // Mengisi seluruh catatan suhu acuan dengan satu nilai suhu.
  private trefFill(t: number) {
    this.tHist = Array(FW.TREF_WIN_S / FW.TREF_BLOCK_S).fill(t)
    this.tAcc = 0
    this.tAccN = 0
    this.uState = 0
  }

  // Menambah satu bacaan suhu lalu mengembalikan suhu acuan terendah.
  private trefUpdate(t: number): number {
    this.tAcc += t
    this.tAccN++
    if (this.tAccN >= FW.TREF_BLOCK_S) {
      this.tHist.shift()
      this.tHist.push(this.tAcc / this.tAccN)
      this.tAcc = 0
      this.tAccN = 0
    }
    return Math.min(...this.tHist)
  }

  // Menjalankan logika firmware selama satu detik dari bacaan TVOC dan suhu.
  step(tvocPpb: number, tempC: number): CoreOutput {
    const out: CoreOutput = { phase: this.phase, u: 0, xHat: 0, delta: 0, pwm: 0 }
    this.tick++

    if (this.phase === 'WARMUP') {
      if (this.tick >= FW.WARMUP_S) this.phase = 'BASELINE'
      out.phase = this.phase
      return out
    }

    if (this.phase === 'BASELINE') {
      if (this.nBase > 0 && tempC - this.sumT / this.nBase >= FW.DT_ON_C) {
        this.sumTvoc = this.sumT = 0
        this.nBase = 0
      }
      this.sumTvoc += tvocPpb
      this.sumT    += tempC
      this.nBase++
      if (this.nBase >= FW.BASELINE_S) {
        this.cBasePpb = this.sumTvoc / this.nBase
        this.tBaseC   = this.sumT / this.nBase
        this.trefFill(this.tBaseC)
        this.phase = 'RUN'
      }
      out.phase = this.phase
      return out
    }

    const dT = tempC - this.trefUpdate(tempC)
    if (!this.uState && dT >= FW.DT_ON_C) this.uState = 1
    else if (this.uState && dT < FW.DT_OFF_C) this.uState = 0
    const u = this.uState
    const z = Math.max(0, (tvocPpb - this.cBasePpb) * FW.PPB_TO_MGM3)
    this.kf.step(z, u)

    out.u = u
    out.xHat = this.kf.x
    out.delta = this.kf.x5 - this.kf.x
    out.pwm = fuzzyPwm(out.xHat, out.delta)
    return out
  }
}

// Kecepatan putar kipas paling tinggi.
const FAN_MAX_RPM = 3300

// Pengaturan pola menyolder untuk satu skenario.
interface ScenarioProfile {
  idleSec:    [number, number]
  solderSec:  [number, number]
  peakPpb:    [number, number]
  filterLeak: number
}

// Pola menyolder untuk setiap skenario simulasi.
const PROFILES: Record<Scenario, ScenarioProfile> = {
  normal:  { idleSec: [60, 180], solderSec: [40, 120], peakPpb: [200, 700],  filterLeak: 0.02 },
  spike:   { idleSec: [20, 60],  solderSec: [60, 150], peakPpb: [700, 1300], filterLeak: 0.06 },
  offline: { idleSec: [60, 180], solderSec: [40, 120], peakPpb: [200, 700],  filterLeak: 0.02 },
  residue: { idleSec: [5, 15],   solderSec: [300, 600], peakPpb: [1000, 1400], filterLeak: 0.06 },
}

// Angka perkiraan kondisi ruangan, panas solder, asap, dan kipas.
const ENV = {
  ROOM_TEMP_C:        26.5,
  ROOM_TEMP_DAILY_C:  0.3,
  SOLDER_HEAT_C:      1.0,
  HEAT_TAU_UP_S:      10,
  HEAT_TAU_DOWN_S:    45,
  SMOKE_DELAY_S:      [8, 20] as [number, number],
  SMOKE_TAU_UP_S:     40,
  FAN_CAPTURE:        0.4,
  RPM_TAU_S:          3,
}

// Pembantu untuk angka acak, membatasi angka, dan membulatkan angka.
const rand  = (min: number, max: number) => min + Math.random() * (max - min)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const round = (v: number, digits = 0) => Number(v.toFixed(digits))

// Membuat gangguan acak yang mirip derau sensor sungguhan.
function gauss(sd: number): number {
  const u = 1 - Math.random()
  const v = Math.random()
  return sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

// Data yang dikirim alat ke server setiap 5 detik.
export interface Reading {
  tvoc_raw_ppb: number
  tvoc_kalman_ppb: number | null
  tvoc_baseline_ppb: number | null
  eco2_ppm: number
  temperature_celsius: number
  humidity_percent: number
  dust_outlet_ugm3: number
  air_status: AirStatus
  fan_duty_percent: number
  fan_rpm: number
}

// Alat EPEN tiruan yang menghasilkan data sensor seperti alat sungguhan.
export class DeviceSimulator {
  private profile: ScenarioProfile
  private core = new FirmwareCore()
  private elapsedSec = 0

  private soldering = false
  private phaseLeftSec: number
  private solderAgeSec = 0
  private smokeDelaySec = 0
  private peak = 0
  private fume = 0
  private heat = 0
  private room = rand(50, 90)
  private roomTempOffset = gauss(0.1)
  private pwm = 0
  private rpm = 0
  private last: { tvoc: number; temp: number; out: CoreOutput } | null = null

  // Menyiapkan alat tiruan dengan skenario tertentu.
  constructor(scenario: Scenario) {
    this.profile = PROFILES[scenario]
    this.phaseLeftSec = FW.WARMUP_S + FW.BASELINE_S + rand(...this.profile.idleSec)
  }

  // Memajukan simulasi 5 detik lalu mengembalikan data yang dikirim alat.
  step(at: Date): Reading {
    for (let i = TICK_SEC - 1; i >= 0; i--) this.second(new Date(at.getTime() - i * 1000))
    return this.payload()
  }

  // Menjalankan satu detik simulasi, yaitu ruangan berubah, sensor dibaca, lalu firmware bekerja.
  private second(at: Date) {
    this.elapsedSec++
    this.advanceSession()

    const heatTgt = this.soldering ? ENV.SOLDER_HEAT_C : 0
    this.heat += (heatTgt - this.heat) / (this.soldering ? ENV.HEAT_TAU_UP_S : ENV.HEAT_TAU_DOWN_S)

    const smoking = this.soldering && this.solderAgeSec >= this.smokeDelaySec
    const fumeTgt = smoking ? this.peak * (1 - ENV.FAN_CAPTURE * this.pwm / 100) : 0
    const tauDown = 90 - 60 * this.pwm / 100
    this.fume += (fumeTgt - this.fume) / (smoking ? ENV.SMOKE_TAU_UP_S : tauDown)
    this.room = clamp(this.room + gauss(0.7), 40, 110)

    const hourWib = toWibWallClock(at).getTime() / 3_600_000 % 24
    this.roomTempOffset = clamp(this.roomTempOffset + gauss(0.005), -0.15, 0.15)
    const temp = ENV.ROOM_TEMP_C + ENV.ROOM_TEMP_DAILY_C * Math.sin(2 * Math.PI * (hourWib - 9) / 24)
      + this.roomTempOffset + this.heat + gauss(0.03)

    const trueTvoc = this.room + this.fume
    const tvoc = this.elapsedSec <= FW.WARMUP_S ? 0 : Math.max(0, Math.round(trueTvoc + gauss(8 + trueTvoc * 0.06)))

    const out = this.core.step(tvoc, temp)
    this.pwm = out.pwm

    this.rpm += (FAN_MAX_RPM * this.pwm / 100 - this.rpm) / ENV.RPM_TAU_S
    this.last = { tvoc, temp, out }
  }

  // Mengubah keluaran firmware detik terakhir menjadi data yang dikirim ke server.
  private payload(): Reading {
    const { tvoc, temp, out } = this.last!
    const run = out.phase === 'RUN'
    const humidity = 64 - (temp - ENV.ROOM_TEMP_C) * 2.5 + gauss(0.4)
    const eco2 = Math.max(400, 400 + tvoc * 0.9 + gauss(15))
    const dust = Math.max(0, 6 + (15 + this.fume * 0.8) * this.profile.filterLeak + gauss(2.5))

    return {
      tvoc_raw_ppb:        Math.round(tvoc),
      tvoc_kalman_ppb:     run ? Math.round(this.core.cBasePpb + out.xHat / FW.PPB_TO_MGM3) : null,
      tvoc_baseline_ppb:   run ? Math.round(this.core.cBasePpb) : null,
      eco2_ppm:            Math.round(eco2),
      temperature_celsius: round(temp, 1),
      humidity_percent:    round(clamp(humidity, 0, 100), 1),
      dust_outlet_ugm3:    round(dust, 1),
      air_status:          run ? AIR_CLASS_STATUS[airClass(out.xHat)] : 'AMAN',
      fan_duty_percent:    Math.round(out.pwm),
      fan_rpm:             this.rpm < 50 ? 0 : Math.max(0, Math.round(this.rpm * (1 + gauss(0.01)))),
    }
  }

  // Berganti antara sesi menyolder dan jeda ketika waktunya habis.
  private advanceSession() {
    this.solderAgeSec++
    if (--this.phaseLeftSec > 0) return
    this.soldering = !this.soldering
    this.solderAgeSec = 0
    if (this.soldering) {
      this.peak = rand(...this.profile.peakPpb)
      this.smokeDelaySec = rand(...ENV.SMOKE_DELAY_S)
      this.phaseLeftSec = rand(...this.profile.solderSec)
    } else {
      this.phaseLeftSec = rand(...this.profile.idleSec)
    }
  }
}
