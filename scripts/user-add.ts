import { PrismaClient } from '@prisma/client'
import { generatePassword, hashPassword } from '../lib/password'
import { type FieldResult, parseEmail, parseText } from '../lib/validation'
import { parseArgs } from './lib/args'

// Koneksi ke database.
const prisma = new PrismaClient()

// Mengambil nilai opsi yang sudah lolos pemeriksaan, atau menghentikan perintah dengan pesan kesalahan.
function valid<T>(flag: string, r: FieldResult<T>): T {
  if (!r.ok) throw new Error(`${flag} ${r.message}`)
  return r.value
}

// Mencatat aksi dari terminal ke riwayat aktivitas supaya tetap terlihat di halaman.
async function logFromTerminal(action: string, target: string, detail?: Record<string, unknown>) {
  try {
    await prisma.activity_logs.create({
      data: { actor_id: null, actor_email: '(terminal)', actor_name: 'Script user:add', action, target, detail: detail as object | undefined },
    })
  } catch (err) {
    console.warn('Gagal mencatat riwayat aktivitas:', err instanceof Error ? err.message : err)
  }
}

// Membuat akun pengelola baru atau mengatur ulang password akun yang sudah ada lewat terminal.
async function main() {
  const args  = parseArgs()
  const email = valid('--email', parseEmail(args.email))
  const name  = args.name?.trim() ? valid('--name', parseText(args.name)) : null

  const password = generatePassword()
  const existing = await prisma.users.findUnique({ where: { email } })

  if (existing) {
    await prisma.users.update({
      where: { id: existing.id },
      data:  {
        password_hash: hashPassword(password), is_active: true, must_change_password: true,
        session_version: { increment: 1 },
        ...(name && { full_name: name }),
      },
    })
    console.log(`Password akun ${email} direset${existing.is_active ? '' : ' dan akun diaktifkan lagi'}.`)
    await logFromTerminal('user.reset_password', email, existing.is_active ? undefined : { reactivated: true })
  } else {
    if (!name) throw new Error('--name wajib diisi untuk akun baru')
    await prisma.users.create({
      data: { email, full_name: name, password_hash: hashPassword(password), must_change_password: true },
    })
    console.log(`Akun ${email} (${name}) dibuat.`)
    await logFromTerminal('user.create', email, { full_name: name })
  }

  console.log(`\nPassword: ${password}`)
  console.log('Password ini hanya ditampilkan sekali. Kirim ke pemilik akun lewat jalur pribadi.')
}

// Menjalankan perintah pembuatan akun.
main()
  .catch(err => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
