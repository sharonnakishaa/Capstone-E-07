import { prisma } from '../lib/prisma'
import { RAW_RETENTION_DAYS } from '../lib/sensor'
import { runRetention } from '../lib/retention'
import { toWibWallClock } from '../lib/wib'
import { parseArgs } from './lib/args'

// Membaca opsi perintah untuk mode uji coba dan jumlah hari penyimpanan.
function retentionOptions() {
  const args   = parseArgs()
  const dryRun = 'dry-run' in args

  let days = RAW_RETENTION_DAYS
  if (args.days !== undefined) {
    if (!/^\d+$/.test(args.days)) throw new Error('--days harus bilangan bulat ≥ 0')
    days = Number(args.days)
  }
  return { dryRun, days }
}

// Menulis waktu dalam format jam WIB.
const fmtWib = (d: Date | null) =>
  d ? toWibWallClock(d).toISOString().slice(0, 16).replace('T', ' ') + ' WIB' : '—'

// Menjalankan retensi data secara manual dari terminal lalu menampilkan hasilnya.
async function main() {
  const r = await runRetention(retentionOptions())

  console.log(`Retensi data mentah : ${r.days} hari`)
  console.log(`Batas (cutoff)      : ${fmtWib(r.cutoff)}`)
  console.log(`Log yang diproses   : ${r.row_count.toLocaleString('id-ID')} baris → ${r.hours.toLocaleString('id-ID')} ringkasan per jam`)
  console.log(`Rentang             : ${fmtWib(r.oldest)} s.d. ${fmtWib(r.newest)}`)

  if (r.row_count === 0) {
    console.log('\nTidak ada data yang melewati masa retensi.')
  } else if (r.dry_run) {
    console.log('\n--dry-run: tidak ada perubahan pada database.')
  } else {
    console.log(`\nSelesai dalam ${(r.duration_ms / 1000).toFixed(1)} detik:`)
    console.log(`  ${r.summarized.toLocaleString('id-ID')} ringkasan per jam ditulis ke sensor_hourly`)
    console.log(`  ${r.deleted.toLocaleString('id-ID')} log mentah dihapus dari sensor_logs`)
  }
}

// Menjalankan perintah retensi data.
main()
  .catch(err => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
