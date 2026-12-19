import { PrismaClient } from '@prisma/client'

// Tempat menyimpan koneksi database supaya tidak dibuat berulang saat pengembangan.
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

// Koneksi database yang dipakai bersama oleh seluruh aplikasi.
export const prisma = globalForPrisma.prisma ?? new PrismaClient()

// Menyimpan koneksi untuk dipakai lagi saat server pengembangan memuat ulang kode.
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
