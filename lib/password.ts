import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

// Panjang hasil hash password dalam byte.
const KEY_LEN = 64

// Mengubah password menjadi hash acak yang aman disimpan di database.
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  return `scrypt$${salt}$${scryptSync(password, salt, KEY_LEN).toString('hex')}`
}

// Mencocokkan password yang diketik dengan hash yang tersimpan.
export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'hex')
  const actual   = scryptSync(password, salt, expected.length || KEY_LEN)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

// Membuat password acak yang mudah diketik tanpa huruf atau angka yang mirip.
export function generatePassword(length = 14): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = randomBytes(length)
  return Array.from(bytes, b => chars[b % chars.length]).join('')
}
