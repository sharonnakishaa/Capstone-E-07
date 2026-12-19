import { PrismaClient } from '@prisma/client'
import { generatePassword, hashPassword } from '../lib/password'
import { DEFAULT_INLET_CM, DEFAULT_LOCATION } from '../lib/validation'
import { DeviceSimulator, TICK_SEC } from './lib/simulation'
import { parseArgs } from './lib/args'

// Lama data contoh yang dibuat, ukuran satu kali simpan, dan jumlah alat maksimum.
const HISTORY_HOURS = 3
const BATCH_SIZE    = 1000
const MAX_DEVICES   = 20

// Akun contoh yang dibuat oleh seed.
const USER = {
  email:     'admin@epen.local',
  full_name: 'Admin EPEN',
}

// Awalan alamat MAC sebagai penanda alat hasil seed.
const MAC_PREFIX = '24:6F:28:00:00:'

// Koneksi ke database.
const prisma = new PrismaClient()

// Membaca jumlah alat contoh yang diminta dari opsi perintah.
function parseDeviceCount(): number {
  const arg = parseArgs().devices
  if (arg === undefined) return 1
  const n = Number(arg)
  if (!/^\d+$/.test(arg) || n < 1 || n > MAX_DEVICES) {
    throw new Error(`--devices harus bilangan bulat 1–${MAX_DEVICES}`)
  }
  return n
}

// Mengisi database dengan akun, alat, dan data sensor contoh.
async function main() {
  const deviceCount = parseDeviceCount()
  const ticks   = Math.floor(HISTORY_HOURS * 3600 / TICK_SEC)
  const startMs = Date.now() - ticks * TICK_SEC * 1000

  let newPassword: string | null = null
  let user = await prisma.users.findUnique({ where: { email: USER.email } })
  if (!user) {
    newPassword = generatePassword()
    user = await prisma.users.create({
      data: { email: USER.email, full_name: USER.full_name, password_hash: hashPassword(newPassword), must_change_password: true },
    })
  }

  const macs = Array.from({ length: deviceCount }, (_, i) => MAC_PREFIX + (i + 1).toString(16).toUpperCase().padStart(2, '0'))

  const { count: deactivated } = await prisma.devices.updateMany({
    where: { mac_address: { startsWith: MAC_PREFIX, notIn: macs }, is_active: true },
    data:  { is_active: false },
  })
  if (deactivated) console.log(`Menonaktifkan ${deactivated} device seed lama`)

  const summary: { name: string; id: string; counts: Record<string, number> }[] = []

  for (const [i, mac_address] of macs.entries()) {
    const device_name = `Epen Meja ${i + 1}`

    const device = await prisma.devices.upsert({
      where:  { mac_address },
      update: { device_name, location: DEFAULT_LOCATION, is_active: true, filter_installed_at: new Date(startMs), last_alert_at: null, last_alert_status: null },
      create: { device_name, location: DEFAULT_LOCATION, mac_address, registered_by: user.id, filter_installed_at: new Date(startMs), inlet_distance_cm: DEFAULT_INLET_CM },
    })

    await Promise.all([
      prisma.sensor_logs.deleteMany({ where: { device_id: device.id } }),
      prisma.sensor_hourly.deleteMany({ where: { device_id: device.id } }),
    ])

    const sim  = new DeviceSimulator('normal')
    const rows = Array.from({ length: ticks }, (_, t) => {
      const recorded_at = new Date(startMs + t * TICK_SEC * 1000)
      return { device_id: device.id, ...sim.step(recorded_at), recorded_at }
    })

    for (let b = 0; b < rows.length; b += BATCH_SIZE) {
      await prisma.sensor_logs.createMany({ data: rows.slice(b, b + BATCH_SIZE) })
      process.stdout.write(`\r${device_name}: ${Math.min(b + BATCH_SIZE, rows.length)}/${rows.length} log`)
    }
    process.stdout.write('\n')

    const counts = rows.reduce<Record<string, number>>((acc, r) => {
      acc[r.air_status] = (acc[r.air_status] ?? 0) + 1
      return acc
    }, {})
    summary.push({ name: device_name, id: device.id, counts })
  }

  console.log(`\nUser : ${user.email}`)
  console.log(newPassword
    ? `       password: ${newPassword}   (hanya ditampilkan sekali — simpan sekarang)`
    : `       password tidak diubah (reset dengan: npm run user:add -- --email=${user.email})`)
  for (const s of summary) {
    console.log(`\n${s.name} — ${DEFAULT_LOCATION}`)
    console.log(`  device_id = ${s.id}`)
    console.log(`  status    : ${Object.entries(s.counts).map(([k, v]) => `${k} ${v}`).join(', ')}`)
  }
  console.log(deviceCount === 1
    ? `\nJalankan simulator:\n  npm run simulate -- --device=${summary[0].id}`
    : `\nJalankan simulator untuk semua device:\n  npm run simulate -- --all`)
}

// Menjalankan perintah seed.
main()
  .catch(err => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
