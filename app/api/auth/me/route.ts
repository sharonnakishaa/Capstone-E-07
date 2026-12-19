import { NextRequest, NextResponse } from 'next/server'
import { SESSION_IDLE_SEC, readSession, touchSession } from '@/lib/auth'
import { INPUT_LIMITS } from '@/lib/validation'

// Memberi tahu siapa yang sedang login beserta batas panjang isian, sekaligus memperpanjang sesi yang aktif.
export async function GET(req: NextRequest) {
  try {
    const session = await readSession(req)
    const res = NextResponse.json({
      user: session?.user ?? null,
      idle_timeout_sec: SESSION_IDLE_SEC,
      ...INPUT_LIMITS,
    })
    if (session) touchSession(res, session.token)
    return res
  } catch (err) {
    console.error('[auth/me]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
