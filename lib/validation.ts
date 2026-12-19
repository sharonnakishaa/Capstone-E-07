import { StatusLabel, isAirStatus, AIR_STATUSES } from './sensor'

// Pesan kesalahan untuk satu isian yang tidak valid.
export interface FieldError {
  field: string
  message: string
}

// Identitas alat saat mengirim data sensor, yaitu alamat MAC-nya.
export type DeviceRef = { mac_address: string }

// Data sensor yang disimpan ke database.
export interface SensorReading {
  tvoc_raw_ppb: number
  tvoc_kalman_ppb: number | null
  tvoc_baseline_ppb: number | null
  eco2_ppm: number
  temperature_celsius: number | null
  humidity_percent: number | null
  dust_outlet_ugm3: number | null
  air_status: StatusLabel
  fan_duty_percent: number
  fan_rpm: number | null
}

// Pola teks untuk UUID dan alamat MAC serta batas angka terbesar di database.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAC_RE  = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/
const INT4_MAX = 2_147_483_647

// Memeriksa apakah sebuah nilai berbentuk UUID.
export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v)
}

// Merapikan alamat MAC ke bentuk baku, atau null kalau tidak valid.
export function normalizeMac(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const mac = v.trim().toUpperCase()
  return MAC_RE.test(mac) ? mac : null
}

// Aturan batas angka untuk satu isian sensor.
interface NumberRule {
  min?: number
  max?: number
  integer?: boolean
}

// Menuliskan aturan batas angka sebagai teks untuk pesan kesalahan.
function describe(rule: NumberRule): string {
  const kind = rule.integer ? 'bilangan bulat' : 'angka'
  if (rule.min !== undefined && rule.max !== undefined) return `harus ${kind} ${rule.min}–${rule.max}`
  if (rule.min !== undefined) return `harus ${kind} ≥ ${rule.min}`
  return `harus ${kind} finite`
}

// Memeriksa apakah sebuah angka memenuhi aturan batasnya.
function checkNumber(v: unknown, rule: NumberRule): boolean {
  if (typeof v !== 'number' || !Number.isFinite(v)) return false
  if (rule.integer && !Number.isInteger(v)) return false
  if (rule.min !== undefined && v < rule.min) return false
  if (rule.max !== undefined && v > rule.max) return false
  return true
}

// Memeriksa data yang dikirim alat dan melaporkan semua isian yang salah sekaligus.
export function parseSensorPayload(body: unknown):
  | { ok: true; device: DeviceRef; data: SensorReading }
  | { ok: false; details: FieldError[] } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, details: [{ field: '(body)', message: 'harus objek JSON' }] }
  }
  const b = body as Record<string, unknown>
  const details: FieldError[] = []
  const has = (field: string) => b[field] !== undefined && b[field] !== null

  const required = (field: string, rule: NumberRule) => {
    if (!has(field)) details.push({ field, message: 'wajib diisi' })
    else if (!checkNumber(b[field], rule)) details.push({ field, message: describe(rule) })
  }
  const optional = (field: string, rule: NumberRule) => {
    if (has(field) && !checkNumber(b[field], rule)) {
      details.push({ field, message: `${describe(rule)} atau null` })
    }
  }

  let device: DeviceRef | null = null
  if (!has('mac_address')) {
    details.push({ field: 'mac_address', message: 'wajib diisi' })
  } else {
    const mac = normalizeMac(b.mac_address)
    if (mac) device = { mac_address: mac }
    else details.push({ field: 'mac_address', message: 'harus format MAC seperti 24:6F:28:AB:CD:EF' })
  }

  required('tvoc_raw_ppb',        { min: 0 })
  optional('tvoc_kalman_ppb',     { min: 0 })
  optional('tvoc_baseline_ppb',   { min: 0 })
  required('eco2_ppm',            { min: 0 })
  optional('temperature_celsius', {})
  optional('humidity_percent',    { min: 0, max: 100 })
  optional('dust_outlet_ugm3',    { min: 0 })
  required('fan_duty_percent',    { min: 0, max: 100 })
  optional('fan_rpm',             { min: 0, max: INT4_MAX, integer: true })

  if (!has('air_status')) {
    details.push({ field: 'air_status', message: 'wajib diisi' })
  } else if (!isAirStatus(b.air_status)) {
    details.push({ field: 'air_status', message: `harus salah satu dari ${AIR_STATUSES.join(', ')}` })
  }

  if (details.length || !device) return { ok: false, details }

  const num = (field: string) => (has(field) ? (b[field] as number) : null)

  return {
    ok: true,
    device,
    data: {
      tvoc_raw_ppb:        b.tvoc_raw_ppb as number,
      tvoc_kalman_ppb:     num('tvoc_kalman_ppb'),
      tvoc_baseline_ppb:   num('tvoc_baseline_ppb'),
      eco2_ppm:            b.eco2_ppm as number,
      temperature_celsius: num('temperature_celsius'),
      humidity_percent:    num('humidity_percent'),
      dust_outlet_ugm3:    num('dust_outlet_ugm3'),
      air_status:          b.air_status as StatusLabel,
      fan_duty_percent:    b.fan_duty_percent as number,
      fan_rpm:             num('fan_rpm'),
    },
  }
}

// Isian alat dari halaman kelola alat setelah diperiksa.
export interface DeviceInput {
  mac_address?: string
  device_name?: string
  location?: string
  inlet_distance_cm?: number
  is_active?: boolean
}

// Panjang maksimal teks bebas seperti nama alat, lokasi, dan nama akun.
export const TEXT_MAX = 60

// Lokasi dan jarak inlet bawaan untuk alat baru yang tidak mengisinya.
export const DEFAULT_LOCATION = 'Lab DTETI'
export const DEFAULT_INLET_CM = 5

// Hasil pemeriksaan satu isian, berupa nilai yang sudah rapi atau pesan kesalahan.
export type FieldResult<T> = { ok: true; value: T } | { ok: false; message: string }

// Memeriksa teks bebas wajib supaya tidak kosong dan tidak terlalu panjang.
export function parseText(v: unknown): FieldResult<string> {
  const s = typeof v === 'string' ? v.trim() : ''
  if (!s) return { ok: false, message: 'wajib diisi' }
  if (s.length > TEXT_MAX) return { ok: false, message: `maksimal ${TEXT_MAX} karakter` }
  return { ok: true, value: s }
}

// Memeriksa isian tambah atau ubah alat.
export function parseDeviceInput(body: unknown, partial: boolean):
  | { ok: true; data: DeviceInput }
  | { ok: false; details: FieldError[] } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, details: [{ field: '(body)', message: 'harus objek JSON' }] }
  }
  const b = body as Record<string, unknown>
  const details: FieldError[] = []
  const data: DeviceInput = {}
  const given = (f: string) => b[f] !== undefined

  if (given('mac_address') || !partial) {
    const mac = normalizeMac(b.mac_address)
    if (mac) data.mac_address = mac
    else details.push({ field: 'mac_address', message: 'harus format MAC seperti 24:6F:28:AB:CD:EF' })
  }

  for (const field of ['device_name', 'location'] as const) {
    if (!given(field) && (partial || field === 'location')) continue
    const r = parseText(b[field])
    if (r.ok) data[field] = r.value
    else details.push({ field, message: r.message })
  }

  if (given('inlet_distance_cm')) {
    const v = b.inlet_distance_cm
    if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 100) data.inlet_distance_cm = v
    else details.push({ field: 'inlet_distance_cm', message: 'harus angka > 0 dan ≤ 100 (cm)' })
  }

  if (given('is_active')) {
    if (typeof b.is_active === 'boolean') data.is_active = b.is_active
    else details.push({ field: 'is_active', message: 'harus true atau false' })
  }

  if (details.length) return { ok: false, details }
  if (partial && Object.keys(data).length === 0) {
    return { ok: false, details: [{ field: '(body)', message: 'tidak ada field yang diubah' }] }
  }
  return { ok: true, data }
}

// Pola email serta batas panjang email dan password.
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const EMAIL_MAX = 120
export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 128

// Kumpulan batas panjang isian yang juga dikirim ke halaman web.
export const INPUT_LIMITS = {
  password_min: PASSWORD_MIN,
  password_max: PASSWORD_MAX,
  email_max: EMAIL_MAX,
  text_max: TEXT_MAX,
}

// Memeriksa dan merapikan alamat email akun.
export function parseEmail(v: unknown): FieldResult<string> {
  const email = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (!email) return { ok: false, message: 'wajib diisi' }
  if (email.length > EMAIL_MAX) return { ok: false, message: `maksimal ${EMAIL_MAX} karakter` }
  if (!EMAIL_RE.test(email)) return { ok: false, message: 'harus alamat email yang valid' }
  return { ok: true, value: email }
}

// Isian akun dari halaman kelola akun setelah diperiksa.
export interface UserInput {
  email?: string
  full_name?: string
  is_active?: boolean
  reset_password?: true
}

// Memeriksa isian tambah atau ubah akun.
export function parseUserInput(body: unknown, partial: boolean):
  | { ok: true; data: UserInput }
  | { ok: false; details: FieldError[] } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, details: [{ field: '(body)', message: 'harus objek JSON' }] }
  }
  const b = body as Record<string, unknown>
  const details: FieldError[] = []
  const data: UserInput = {}
  const given = (f: string) => b[f] !== undefined

  if (!partial) {
    const r = parseEmail(b.email)
    if (r.ok) data.email = r.value
    else details.push({ field: 'email', message: r.message })
  } else if (given('email')) {
    details.push({ field: 'email', message: 'tidak bisa diubah; buat akun baru lalu nonaktifkan yang lama' })
  }

  if (given('full_name') || !partial) {
    const r = parseText(b.full_name)
    if (r.ok) data.full_name = r.value
    else details.push({ field: 'full_name', message: r.message })
  }

  if (partial && given('is_active')) {
    if (typeof b.is_active === 'boolean') data.is_active = b.is_active
    else details.push({ field: 'is_active', message: 'harus true atau false' })
  }

  if (partial && given('reset_password')) {
    if (b.reset_password === true) data.reset_password = true
    else details.push({ field: 'reset_password', message: 'harus true' })
  }

  if (details.length) return { ok: false, details }
  if (partial && Object.keys(data).length === 0) {
    return { ok: false, details: [{ field: '(body)', message: 'tidak ada field yang diubah' }] }
  }
  return { ok: true, data }
}

// Memeriksa password baru dan mengembalikan pesan kesalahan, atau null kalau sudah sesuai.
export function checkNewPassword(pw: unknown): string | null {
  if (typeof pw !== 'string' || !pw) return 'Password baru wajib diisi'
  if (pw.length < PASSWORD_MIN) return `Password baru minimal ${PASSWORD_MIN} karakter`
  if (pw.length > PASSWORD_MAX) return `Password baru maksimal ${PASSWORD_MAX} karakter`
  if (!pw.trim()) return 'Password baru tidak boleh hanya spasi'
  return null
}
