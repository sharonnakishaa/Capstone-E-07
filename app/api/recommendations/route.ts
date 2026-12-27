import { NextRequest, NextResponse } from 'next/server'
import { recommendationsForActiveDevices, recommendationsForDevice } from '@/lib/recommendations'
import { isUuid } from '@/lib/validation'

// Mengambil rekomendasi tindakan untuk satu alat, atau untuk semua alat aktif kalau device_id tidak diisi.
export async function GET(req: NextRequest) {
  const deviceId = new URL(req.url).searchParams.get('device_id')
  if (deviceId !== null && !isUuid(deviceId)) return NextResponse.json({ error: 'device_id harus UUID' }, { status: 400 })

  try {
    if (deviceId === null) return NextResponse.json({ data: await recommendationsForActiveDevices() })

    const result = await recommendationsForDevice(deviceId)
    if (!result) return NextResponse.json({ error: 'Device tidak ditemukan', device_id: deviceId }, { status: 404 })
    return NextResponse.json(result)
  } catch (err) {
    console.error('[recommendations]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
