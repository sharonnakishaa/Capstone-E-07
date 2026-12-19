import { NextResponse } from 'next/server'
import { clearSessionCookie } from '@/lib/auth'

// Mengeluarkan pengguna dengan menghapus cookie sesinya.
export function POST() {
  const res = NextResponse.json({ success: true })
  clearSessionCookie(res)
  return res
}
