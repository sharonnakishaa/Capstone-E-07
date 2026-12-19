import { redirect } from 'next/navigation'

// Mengarahkan alamat utama situs ke halaman ringkasan lab.
export default function Home() {
  redirect('/lab.html')
}
