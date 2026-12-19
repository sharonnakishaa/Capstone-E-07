import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/auth'
import { generatePassword, hashPassword } from '@/lib/password'
import { isUuid, parseUserInput } from '@/lib/validation'
import { USER_SELECT } from '@/lib/users'
import { logActivity } from '@/lib/activity'

// Mengubah akun pengelola lain, yaitu nama, status aktif, atau mengatur ulang password-nya.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireUser(req)
  if (actor instanceof NextResponse) return actor

  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'id akun harus UUID' }, { status: 400 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Body bukan JSON valid' }, { status: 400 })
  }

  const parsed = parseUserInput(body, true)
  if (!parsed.ok) {
    return NextResponse.json({ error: 'Validasi gagal', details: parsed.details }, { status: 400 })
  }
  const { full_name, is_active, reset_password } = parsed.data

  if (id === actor.id && is_active === false) {
    return NextResponse.json({ error: 'Tidak bisa menonaktifkan akun sendiri' }, { status: 400 })
  }
  if (id === actor.id && reset_password) {
    return NextResponse.json({ error: 'Untuk akun sendiri, pakai Ganti password' }, { status: 400 })
  }

  const password = reset_password ? generatePassword() : null
  const endSessions = reset_password || is_active === false

  try {
    const user = await prisma.$transaction(async tx => {
      const me = await tx.users.findUnique({ where: { id: actor.id }, select: { is_active: true } })
      if (!me?.is_active) throw new ActorInactive()
      return tx.users.update({
        where: { id },
        data: {
          ...(full_name !== undefined && { full_name }),
          ...(is_active !== undefined && { is_active }),
          ...(password && { password_hash: hashPassword(password), must_change_password: true }),
          ...(endSessions && { session_version: { increment: 1 } }),
        },
        select: USER_SELECT,
      })
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (full_name !== undefined) await logActivity(actor, 'user.rename', user.email, { full_name })
    if (is_active !== undefined) await logActivity(actor, is_active ? 'user.activate' : 'user.deactivate', user.email)
    if (reset_password) await logActivity(actor, 'user.reset_password', user.email)

    return NextResponse.json({ user, ...(password && { password }) })
  } catch (err) {
    if (err instanceof ActorInactive) {
      return NextResponse.json({ error: 'Akun Anda baru saja dinonaktifkan' }, { status: 403 })
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2025') return NextResponse.json({ error: 'Akun tidak ditemukan', user_id: id }, { status: 404 })
      if (err.code === 'P2034') return NextResponse.json({ error: 'Akun sedang diubah pengelola lain. Coba lagi.' }, { status: 409 })
    }
    console.error('[admin/users PATCH]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// Penanda galat ketika akun yang sedang mengubah ternyata baru saja dinonaktifkan.
class ActorInactive extends Error {}
