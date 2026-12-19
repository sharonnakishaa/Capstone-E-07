import { PrismaClient } from '@prisma/client'
import { DEFAULT_INLET_CM, DEFAULT_LOCATION, parseDeviceInput } from '../lib/validation'
import { parseArgs } from './lib/args'

// Nama opsi perintah untuk setiap isian, dipakai di pesan kesalahan.
const FLAGS: Record<string, string> = {
  mac_address: '--mac', device_name: '--name', location: '--location', inlet_distance_cm: '--inlet',
}

// Koneksi ke database.
const prisma = new PrismaClient()

// Mendaftarkan alat baru atau memperbarui alat yang alamat MAC-nya sudah terdaftar lewat terminal.
async function main() {
  const args = parseArgs()
  const text = (v: string | undefined) => (v?.trim() ? v : undefined)
  const parsed = parseDeviceInput({
    mac_address:       args.mac ?? '',
    device_name:       text(args.name),
    location:          text(args.location),
    inlet_distance_cm: args.inlet === undefined ? undefined : Number(args.inlet),
  }, true)
  if (!parsed.ok) throw new Error(parsed.details.map(d => `${FLAGS[d.field] ?? d.field} ${d.message}`).join('\n'))
  const { device_name: name, location, inlet_distance_cm: inlet } = parsed.data
  const mac = parsed.data.mac_address!

  const existing = await prisma.devices.findUnique({ where: { mac_address: mac } })

  const device = existing
    ? await prisma.devices.update({
        where: { id: existing.id },
        data: {
          is_active: true,
          ...(name && { device_name: name }),
          ...(location && { location }),
          ...(inlet !== undefined && { inlet_distance_cm: inlet }),
        },
      })
    : await (async () => {
        if (!name) throw new Error('--name wajib diisi untuk alat baru, misalnya --name="Epen Meja 1"')
        const owner = await prisma.users.findFirst({ orderBy: { created_at: 'asc' } })
        if (!owner) throw new Error('Belum ada akun. Buat dulu dengan: npm run user:add -- --email=... --name=...')
        return prisma.devices.create({
          data: {
            device_name:       name,
            location:          location ?? DEFAULT_LOCATION,
            mac_address:       mac,
            inlet_distance_cm: inlet ?? DEFAULT_INLET_CM,
            registered_by:     owner.id,
          },
        })
      })()

  await prisma.unregistered_macs.deleteMany({ where: { mac_address: mac } })

  console.log(existing ? 'Alat diperbarui dan diaktifkan:' : 'Alat baru terdaftar:')
  console.log(`  nama      : ${device.device_name}`)
  console.log(`  lokasi    : ${device.location}`)
  console.log(`  mac       : ${device.mac_address}`)
  console.log(`  device_id : ${device.id}`)
  console.log(`  inlet     : ${device.inlet_distance_cm} cm`)
  console.log('\nFirmware cukup mengirim "mac_address" di payload; device_id tidak perlu ditanam.')
}

// Menjalankan perintah pendaftaran alat.
main()
  .catch(err => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
