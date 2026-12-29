import 'dotenv/config'
import { prisma } from '../lib/prisma'
import { logActivity } from '../lib/activity'
import { buildDemoDevices } from './lib/demo-data'
import { parseArgs } from './lib/args'

// Awalan alamat MAC, lokasi, dan ukuran satu kali simpan untuk alat simulasi rekomendasi.
const MAC_PREFIX = '24:6F:28:00:01:'
const LOCATION   = 'Data simulasi'
const BATCH_SIZE = 1000
const INLET_CM   = 5

// Penanda di riwayat aktivitas bahwa aksi berasal dari skrip ini.
const SCRIPT = 'db:seed:demo'

// Mengambil nama host basis data dari DATABASE_URL tanpa menampilkan password.
function databaseHost(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? '').host || '(tidak diketahui)'
  } catch {
    return '(DATABASE_URL tidak valid)'
  }
}

// Mengambil akun pengelola aktif pertama sebagai pemilik alat dan pelaku di riwayat aktivitas.
async function firstActiveUser() {
  const user = await prisma.users.findFirst({
    where: { is_active: true },
    orderBy: { created_at: 'asc' },
    select: { id: true, email: true, full_name: true },
  })
  if (!user) throw new Error('Belum ada akun pengelola aktif. Buat dulu dengan: npm run user:add -- --email=<email>')
  return user
}

// Menghapus alat simulasi beserta lognya lewat cascade, lalu mencatatnya di riwayat aktivitas.
async function removeDevices(actor: Awaited<ReturnType<typeof firstActiveUser>>, macs?: string[]) {
  const devices = await prisma.devices.findMany({
    where: { mac_address: macs ? { startsWith: MAC_PREFIX, notIn: macs } : { startsWith: MAC_PREFIX } },
    select: { id: true, device_name: true, mac_address: true },
  })
  for (const d of devices) {
    const [logs, hourly] = await Promise.all([
      prisma.sensor_logs.count({ where: { device_id: d.id } }),
      prisma.sensor_hourly.count({ where: { device_id: d.id } }),
    ])
    await prisma.devices.delete({ where: { id: d.id } })
    await logActivity(actor, 'device.delete', d.device_name, {
      mac_address: d.mac_address, deleted_logs: logs, deleted_hourly: hourly, script: SCRIPT,
    })
    console.log(`Menghapus ${d.device_name} (${d.mac_address}) beserta ${logs} log dan ${hourly} ringkasan per jam`)
  }
  return devices.length
}

// Membuat atau memperbarui satu alat simulasi lalu mengisi ulang datanya.
async function seedDevice(actor: Awaited<ReturnType<typeof firstActiveUser>>, plan: ReturnType<typeof buildDemoDevices>[number]) {
  const mac_address = MAC_PREFIX + plan.mac_suffix
  const existing = await prisma.devices.findUnique({ where: { mac_address }, select: { id: true } })
  const fields = {
    device_name: plan.device_name,
    location: LOCATION,
    is_active: true,
    inlet_distance_cm: INLET_CM,
    filter_installed_at: plan.filter_installed_at,
    filter_installed_by: actor.id,
    last_alert_at: null,
    last_alert_status: null,
  }
  const device = existing
    ? await prisma.devices.update({ where: { id: existing.id }, data: fields })
    : await prisma.devices.create({ data: { ...fields, mac_address, registered_by: actor.id } })
  if (!existing) {
    await logActivity(actor, 'device.create', device.device_name, { mac_address, location: LOCATION, script: SCRIPT })
  }

  await Promise.all([
    prisma.sensor_logs.deleteMany({ where: { device_id: device.id } }),
    prisma.sensor_hourly.deleteMany({ where: { device_id: device.id } }),
  ])

  const logs = plan.logs.map(l => ({ device_id: device.id, ...l }))
  for (let b = 0; b < logs.length; b += BATCH_SIZE) {
    await prisma.sensor_logs.createMany({ data: logs.slice(b, b + BATCH_SIZE) })
    process.stdout.write(`\r${plan.device_name}: ${Math.min(b + BATCH_SIZE, logs.length)}/${logs.length} log`)
  }
  if (plan.hourly.length) {
    await prisma.sensor_hourly.createMany({ data: plan.hourly.map(h => ({ device_id: device.id, ...h })) })
  }
  process.stdout.write(logs.length ? '\n' : `${plan.device_name}: tanpa data\n`)
  if (plan.hourly.length) console.log(`${plan.device_name}: ${plan.hourly.length} ringkasan per jam`)
  return device.id
}

// Mengisi atau membersihkan alat simulasi untuk memeriksa rekomendasi tindakan.
async function main() {
  const args = parseArgs()
  const cleanup = 'cleanup' in args

  console.log(`Basis data: ${databaseHost()}`)
  console.log('PERINGATAN: skrip ini menulis alat bertanda [SIMULASI] dan ribuan baris data sensor.')
  console.log('Jalankan di basis data pengembangan, bukan basis data yang dipakai alat asli.')
  if (!('yes' in args)) {
    console.log(`\nTidak ada yang diubah. Tambahkan --yes untuk melanjutkan:`)
    console.log(`  npm run ${SCRIPT} -- --yes`)
    console.log(`  npm run ${SCRIPT} -- --cleanup --yes   (menghapus semua alat berawalan MAC ${MAC_PREFIX})`)
    process.exitCode = 1
    return
  }

  const actor = await firstActiveUser()

  if (cleanup) {
    const n = await removeDevices(actor)
    console.log(n ? `\nSelesai: ${n} alat simulasi dihapus.` : '\nTidak ada alat simulasi untuk dihapus.')
    return
  }

  const plans = buildDemoDevices(new Date())
  await removeDevices(actor, plans.map(p => MAC_PREFIX + p.mac_suffix))

  const ids: string[] = []
  for (const plan of plans) ids.push(await seedDevice(actor, plan))

  console.log(`\nPemilik alat: ${actor.full_name} <${actor.email}> · lokasi "${LOCATION}"`)
  plans.forEach((p, i) => {
    console.log(`\n${p.device_name}`)
    console.log(`  device_id = ${ids[i]}`)
    console.log(`  data      : ${p.note}`)
    console.log(`  diharapkan: ${p.expected.length ? p.expected.join(', ') : 'tidak ada rekomendasi'} · kondisi alat ${p.expected_health}`)
  })

  const residue = plans.findIndex(p => p.expected.includes('room_residue'))
  console.log(`\nJalankan simulator untuk "${plans[residue].device_name}" (biarkan ±10 menit sampai rekomendasi muncul):`)
  console.log(`  npm run simulate -- --device=${ids[residue]} --scenario=residue`)
  console.log('  Catatan: simulator mengirim lewat POST /api/sensor, jadi email peringatan Waspada/Berbahaya ikut terkirim ke ALERT_EMAIL_TO.')
  console.log(`\nPeriksa hasilnya:\n  curl http://localhost:3000/api/recommendations`)
  console.log(`Hapus semua alat simulasi:\n  npm run ${SCRIPT} -- --cleanup --yes`)
}

// Menjalankan skrip dan menutup koneksi database.
main()
  .catch(err => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
