import { NextResponse } from 'next/server'
import { getPublicConfig } from '@/lib/sensor'

// Mengirim pengaturan umum seperti batas kualitas udara ke halaman web.
export function GET() {
  return NextResponse.json(getPublicConfig())
}
