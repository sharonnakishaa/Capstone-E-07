import { NextRequest, NextResponse } from 'next/server'
import { runRetention } from '@/lib/retention'
import { purgeOldLoginFailures } from '@/lib/rate-limit'
import { safeEqual } from '@/lib/secure-compare'

// Memberi waktu hingga 60 detik untuk meringkas dan menghapus data lama.
export const maxDuration = 60

// Dijalankan otomatis setiap hari untuk meringkas data lama per jam, menghapus data mentahnya, dan membersihkan catatan login gagal.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error('[cron/retention] CRON_SECRET belum diset — retensi tidak dijalankan')
    return NextResponse.json({ error: 'CRON_SECRET belum diset' }, { status: 500 })
  }
  if (!safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const dryRun = new URL(req.url).searchParams.get('dry_run') === '1'

  try {
    const result = await runRetention({ dryRun })
    const login_failures_purged = dryRun ? 0 : await purgeOldLoginFailures()
    console.info(
      `[cron/retention] ${dryRun ? 'dry run: ' : ''}${result.row_count} log < ${result.cutoff.toISOString()} → ` +
      `${result.summarized} ringkasan, ${result.deleted} dihapus (${result.duration_ms} ms); ` +
      `${login_failures_purged} catatan login gagal dibersihkan`
    )
    return NextResponse.json({ success: true, ...result, login_failures_purged })
  } catch (err) {
    console.error('[cron/retention]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
