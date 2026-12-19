import { createHash, timingSafeEqual } from 'node:crypto'

// Membandingkan dua kunci rahasia dengan waktu yang selalu sama supaya isinya tidak bisa ditebak.
export function safeEqual(a: string, b: string): boolean {
  const x = createHash('sha256').update(a).digest()
  const y = createHash('sha256').update(b).digest()
  return timingSafeEqual(x, y)
}
