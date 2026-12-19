import type { Metadata } from 'next'

// Judul dan deskripsi situs yang tampil di tab browser.
export const metadata: Metadata = {
  title: 'EPEN — Monitoring Kualitas Udara',
  description: 'Sistem monitoring kualitas udara Lab DTETI berbasis IoT',
}

// Kerangka HTML dasar untuk semua halaman Next.js.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  )
}
