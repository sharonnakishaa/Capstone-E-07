import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from './prisma'

// Nama cookie sesi, umur maksimal sesi, dan batas waktu sesi tanpa aktivitas.
export const SESSION_COOKIE = 'epen_session'
export const SESSION_TTL_SEC = 7 * 24 * 3600
export const SESSION_IDLE_SEC = 30 * 60
// Kelonggaran waktu untuk jeda antar-ping dari browser sebelum sesi dianggap tidak aktif.
const IDLE_GRACE_SEC = 2 * 60
// Jarak waktu minimum sebelum cookie sesi ditulis ulang supaya tidak diperbarui di setiap permintaan.
const TOUCH_AFTER_SEC = 60

// Data pengelola yang sedang login, yang dipakai oleh API.
export interface SessionUser {
  id: string
  email: string
  full_name: string
  must_change_password: boolean
}

// Mengambil kunci rahasia sesi dari pengaturan server dan menolak kunci yang terlalu pendek.
function secret(): string {
  const s = process.env.SESSION_SECRET
  if (!s || s.length < 32) throw new Error('SESSION_SECRET belum diset atau kurang dari 32 karakter')
  return s
}

// Membuat tanda tangan untuk isi cookie supaya tidak bisa dipalsukan.
const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url')

// Waktu sekarang dalam detik.
const nowSec = () => Math.floor(Date.now() / 1000)

// Isi cookie sesi setelah dibaca.
interface SessionToken {
  uid: string
  v: number
  exp: number
  la: number
}

// Membuat isi cookie sesi baru yang sudah ditandatangani.
function createSessionToken(userId: string, version: number, exp = nowSec() + SESSION_TTL_SEC): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, v: version, exp, la: nowSec() })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

// Membaca cookie sesi dan memastikan tanda tangan, masa berlaku, dan batas tidak aktifnya masih sah.
function readSessionToken(token: string | undefined): SessionToken | null {
  if (!token) return null
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null

  const expected = Buffer.from(sign(payload))
  const actual   = Buffer.from(signature)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null

  try {
    const { uid, v, exp, la } = JSON.parse(Buffer.from(payload, 'base64url').toString())
    if (typeof uid !== 'string' || typeof v !== 'number' || typeof exp !== 'number' || typeof la !== 'number') return null
    const now = nowSec()
    if (exp < now) return null
    if (now - la > SESSION_IDLE_SEC + IDLE_GRACE_SEC) return null
    return { uid, v, exp, la }
  } catch {
    return null
  }
}

// Mengambil pengguna yang login beserta isi cookie sesinya dari permintaan.
export async function readSession(req: NextRequest): Promise<{ user: SessionUser; token: SessionToken } | null> {
  const token = readSessionToken(req.cookies.get(SESSION_COOKIE)?.value)
  if (!token) return null
  const user = await findSessionUser(token)
  return user ? { user, token } : null
}

// Mengambil pengguna yang login dari cookie, atau null kalau belum login.
async function getSessionUser(req: NextRequest): Promise<SessionUser | null> {
  return (await readSession(req))?.user ?? null
}

// Mencari akun pemilik sesi di database dan memastikan akunnya masih aktif dan sesinya belum dicabut.
async function findSessionUser(token: SessionToken): Promise<SessionUser | null> {
  const user = await prisma.users.findUnique({
    where: { id: token.uid },
    select: {
      id: true, email: true, full_name: true, must_change_password: true,
      is_active: true, session_version: true,
    },
  })
  if (!user || !user.is_active || user.session_version !== token.v) return null
  return { id: user.id, email: user.email, full_name: user.full_name, must_change_password: user.must_change_password }
}

// Memastikan permintaan berasal dari pengelola yang sudah login, atau mengembalikan jawaban penolakan.
export async function requireUser(
  req: NextRequest,
  { allowPendingPassword = false }: { allowPendingPassword?: boolean } = {},
): Promise<SessionUser | NextResponse> {
  let user: SessionUser | null
  try {
    user = await getSessionUser(req)
  } catch (err) {
    console.error('[auth]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
  if (!user) {
    return NextResponse.json({ error: 'Silakan masuk terlebih dahulu' }, { status: 401 })
  }
  if (user.must_change_password && !allowPendingPassword) {
    return NextResponse.json(
      { error: 'Ganti password sementara Anda terlebih dahulu', code: 'must_change_password' },
      { status: 403 }
    )
  }
  return user
}

// Memasang cookie sesi baru pada jawaban server.
export function setSessionCookie(res: NextResponse, userId: string, version: number, exp = nowSec() + SESSION_TTL_SEC) {
  res.cookies.set(SESSION_COOKIE, createSessionToken(userId, version, exp), {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path:     '/',
    maxAge:   Math.max(0, exp - nowSec()),
  })
}

// Memperbarui waktu aktivitas terakhir di cookie tanpa memperpanjang batas tujuh hari.
export function touchSession(res: NextResponse, token: SessionToken) {
  if (nowSec() - token.la >= TOUCH_AFTER_SEC) setSessionCookie(res, token.uid, token.v, token.exp)
}

// Menghapus cookie sesi supaya pengguna keluar.
export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 })
}
