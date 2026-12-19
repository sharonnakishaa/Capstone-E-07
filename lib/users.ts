import type { Prisma } from '@prisma/client'

// Kolom akun yang boleh dikirim ke halaman kelola akun tanpa password.
export const USER_SELECT = {
  id: true, email: true, full_name: true, is_active: true, must_change_password: true,
  last_login: true, created_at: true,
} satisfies Prisma.usersSelect
