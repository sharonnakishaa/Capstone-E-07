// Zona waktu WIB beserta selisihnya dari UTC.
export const WIB_TZ = 'Asia/Jakarta'
export const WIB_OFFSET = '+07:00'
export const WIB_OFFSET_MS = 7 * 3_600_000

// Menggeser waktu tujuh jam supaya jam yang terbaca sama dengan jam WIB.
export const toWibWallClock = (d: Date) => new Date(d.getTime() + WIB_OFFSET_MS)

// Mengambil tanggal WIB dari sebuah waktu.
export const wibYmd = (d: Date) => toWibWallClock(d).toISOString().slice(0, 10)
