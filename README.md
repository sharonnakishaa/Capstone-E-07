# EPEN — Dashboard Monitoring Fume Extractor

Dashboard monitoring untuk **Epen**, alat *fume extractor* asap solder di lab DTETI UGM (Capstone E-07).

ESP32 pada alat membaca sensor, menyaring nilai TVOC dengan **Kalman filter**, lalu menentukan status udara dan kecepatan kipas dengan **fuzzy logic**. Hasilnya dikirim ke server ini. Server **tidak menghitung status sendiri**: server menyimpan, menampilkan, mengirim notifikasi email, dan menyusun [rekomendasi tindakan](#rekomendasi-tindakan) dari data yang sudah tersimpan.

### Desain alat (ringkas)

| Komponen | Keterangan |
|---|---|
| Sensor gas | SGP30: TVOC (ppb) dan eCO₂ (ppm) |
| Sensor suhu/RH | SHT31 |
| Sensor debu | GP2Y, dipasang di **outlet** untuk memantau apakah filter masih efektif |
| Kipas | PWM 4-pin dengan tacho (data RPM) |
| Susunan filter | Inlet → karbon aktif → kipas → HEPA → outlet |
| Posisi inlet | Disarankan **5 cm** dari titik solder, menghadap sumber asap |

## Fitur

**Ringkasan Lab (`/lab.html`, halaman utama)**
- Satu kartu per Epen: status fuzzy, TVOC Kalman dan mentah, duty kipas, RPM, kenaikan debu outlet (nilai mentah saat kursor diarahkan), serta umur data terakhir. Alat yang baru menyala ditandai "Pemanasan sensor".
- Kartu diurutkan dari yang paling perlu ditangani: BERBAHAYA → WASPADA → OFFLINE → AMAN. Kalau lokasinya lebih dari satu, kartu dikelompokkan per lokasi.
- Ringkasan jumlah alat per status di bagian atas, dan judul tab browser ikut menampilkan jumlah alat BERBAHAYA/WASPADA.
- Setiap kartu punya satu baris ringkas [rekomendasi tindakan](#rekomendasi-tindakan), misalnya "⚠ 2 rekomendasi · Perlu tindakan", berwarna sesuai tingkat tertinggi. Datanya diambil setiap 60 detik, terpisah dari polling 5 detik.
- Klik kartu untuk membuka dashboard detail alat tersebut. Halaman ini bisa dibuka tanpa login, misalnya di monitor lab.

**Dashboard detail (`/index.html?device=<id>`)**
- Banner status fuzzy terkini (AMAN / WASPADA / BERBAHAYA) sesuai `air_status` yang dikirim ESP32.
- Indikator koneksi: **TERHUBUNG** kalau umur data terakhir ≤ 15 detik (dihitung terhadap `server_time`), **OFFLINE** kalau lebih lama, lengkap dengan banner "Tidak ada data dari perangkat".
- Bagian **Rekomendasi** tepat di bawah banner: badge **Kondisi alat** (Baik / Perlu perhatian / Perlu tindakan) dan satu kartu per rekomendasi berisi judul, alasan beserta angkanya, dan daftar tindakan. Warnanya merah untuk tingkat tinggi, kuning untuk sedang, dan biru untuk info. Dimuat ulang setiap 60 detik, saat alat diganti, dan setelah filter dicatat diganti. Lihat [Rekomendasi tindakan](#rekomendasi-tindakan).
- Kartu TVOC (nilai Kalman, dengan nilai mentah sebagai pembanding), kenaikan debu outlet (dengan nilai diam dan nilai mentah sebagai pembanding, lihat [Debu outlet: nilai mentah dan kenaikan](#debu-outlet-nilai-mentah-dan-kenaikan)), suhu, dan kelembapan.
- Grafik tren TVOC dengan dua garis (Kalman dan mentah), garis ambang referensi, dan tooltip saat kursor diarahkan ke grafik.
- Statistik sesi: TVOC tertinggi, terendah, dan rata-rata, baseline TVOC, duty kipas, serta RPM kipas.
- Panel Info Perangkat: jarak inlet yang direkomendasikan, jam operasi filter (bisa direset Pengelola Lab lewat tombol **Filter diganti…**, beserta nama pencatatnya) dengan batang **Pemakaian filter X%** dan keterangan "batas 200 jam · akumulasi debu Y/2.500 µg/m³·jam", rata-rata kenaikan debu outlet pada 30 data terakhir, serta panduan singkat dengan tautan **Panduan lengkap →**. Kartu debu tidak memakai batas debu sesaat, karena firmware tidak punya batas debu. Kondisi filter dinilai dari jam operasi dan akumulasi debu (lihat [Rekomendasi tindakan](#rekomendasi-tindakan)).
- Satuan **ppb** (kartu TVOC) dan **µg/m³** (kartu debu) diberi `title` dan ikon (i) yang menjelaskan artinya saat diarahkan, difokuskan, atau disentuh.
- Ambang, label, warna, interval, dan batas rekomendasi diambil dari `/api/config`, tidak di-hardcode di frontend.
- Tema terang/gelap dan tampilan responsif sampai lebar 375 px.

**Tren jangka panjang (`/trends.html?device=<id>`)**
- Rekap **harian (WIB)** satu alat untuk **7, 30, atau 90 hari**. Bisa dibuka tanpa login, dan ditautkan dari dashboard detail serta halaman log.
- Kotak ringkasan: total jam alat menyala, jam status Berbahaya dan Waspada (beserta hari terburuknya), dan rata-rata TVOC.
- Grafik **durasi status per hari** (batang bertumpuk Aman/Waspada/Berbahaya, dalam jam), **TVOC harian** (rata-rata dan puncak), serta **puncak kenaikan debu outlet harian** (tooltip: nilai diam harian, rata-rata dan puncak mentah). Kalau semua hari dalam rentang sudah diringkas per jam, grafik debu kembali ke rata-rata nilai mentah.
- Data 60 hari terakhir dari log mentah, yang lebih lama dari ringkasan per jam hasil retensi, sehingga rentang 90 hari tetap utuh.

**Halaman log (`/logs.html`)**
- Semua data sensor dengan pagination 50 baris per halaman.
- Filter rentang tanggal (WIB, salah satu sisi boleh kosong). Rentang tersimpan di URL (`?device=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD`), jadi bisa dimuat ulang atau dibagikan. Default: semua data.
- Ekspor Excel (`.xlsx`) persis untuk rentang yang sedang ditampilkan, maksimal 50.000 baris, dengan baris judul berwarna dan dibekukan. Khusus Pengelola Lab. Ekspor yang berhasil dicatat di [riwayat aktivitas](#riwayat-aktivitas) (siapa, alat, rentang, jumlah baris).
- **Hapus data** untuk rentang yang sedang ditampilkan (misalnya data dummy dari seed atau sesi uji yang gagal). Khusus Pengelola Lab. Modal konfirmasi menampilkan jumlah baris yang akan hilang, menawarkan ekspor dulu, dan mewajibkan mengetik nama alat. Ringkasan per jam (`sensor_hourly`) di rentang itu ikut dihapus, jadi grafik tren dan jam operasi filter ikut berubah. Penghapusan dicatat di [riwayat aktivitas](#riwayat-aktivitas) (siapa, alat, rentang, jumlah baris).

**Panduan pengguna (`/panduan.html`)**
- Cara memakai alat, arti status (teks dari `STATUS_META` lewat `/api/config`), arti rekomendasi beserta batasnya (angka dari `/api/config`), arti satuan (ppb, µg/m³, µg/m³·jam, duty cycle, RPM, °C dan %RH), dan siapa yang bisa melihat atau mengubah data.
- Ditautkan dari tombol **Panduan** di topbar semua halaman, dari halaman login, dan dari panduan singkat di dashboard detail. Bisa dibuka tanpa login.

**Login Pengelola Lab (`/login.html`)**
- Semua halaman pemantauan bisa dibuka **tanpa login**.
- Login hanya dibutuhkan untuk aksi yang mengubah atau mengunduh data: **mencatat penggantian filter**, **ekspor Excel**, **Kelola Alat**, dan **Kelola Akun**. Lihat [Login dan akun](#login-dan-akun).

**Kelola Alat (`/devices.html`, khusus Pengelola Lab)**
- Daftarkan alat dari panel **Alat baru terdeteksi** (MAC yang mengirim data tapi belum terdaftar) tanpa mengetik MAC.
- Tambah, ubah, serta aktifkan/nonaktifkan alat. Lihat [Mendaftarkan alat](#mendaftarkan-alat).
- **Hapus permanen** alat yang sudah nonaktif, beserta semua log dan ringkasan per jamnya. Modal konfirmasi menampilkan jumlah data yang akan hilang dan mewajibkan mengetik nama alat. Penghapusan dicatat di [riwayat aktivitas](#riwayat-aktivitas).

**Backend**
- Validasi payload ESP32: tipe, rentang, dan enum. Semua field yang salah dilaporkan sekaligus.
- Notifikasi email dengan cooldown 15 menit dan pengecualian eskalasi WASPADA → BERBAHAYA. Klaim alert dilakukan secara atomic supaya email tidak terkirim ganda.
- Rekomendasi tindakan per alat (filter, ruangan, perawatan sensor) dari agregat SQL, dengan cache 60 detik.
- Simulator ESP32 dan seed data untuk pengujian tanpa hardware.

## Debu outlet: nilai mentah dan kenaikan

**Kenapa nilai mentah memuat offset.** Firmware mengirim debu **absolut** dari GP2Y1014AU0F:

```
dust_outlet_ugm3 = (Vo − 0,236 V) / (5 V per mg/m³) × 1000
```

Angka 0,236 V adalah tegangan udara bersih (Voc) yang dipakai firmware. Padahal Voc berbeda untuk setiap unit sensor (datasheet: 0–1,5 V, tipikal 0,9 V). Pada alat ini Vo saat diam ±0,50 V, jadi nilai absolut selalu memuat **offset ±52 µg/m³**, (0,50 − 0,236) / 5 × 1000. Data expo 6–7 Nov 2026 (4.465 baris) menunjukkan hal itu: saat kipas mati maupun menyala pelan, debu stabil di median 52,7 µg/m³ (IQR 50,8–54,8). Lonjakan hanya muncul saat menyolder, sampai ±730 µg/m³ (batas jenuh sensor).

OLED alat menampilkan debu **relatif** terhadap udara ruangan. Nilai relatif itu tidak dikirim, dan firmware tidak diubah. Karena itu dashboard **memperkirakan** kenaikan yang sama dari data yang tersimpan.

**Algoritma nilai diam** (`lib/dust-core.ts`, konstanta `DUST_RISE`). Untuk setiap sampel debu pada waktu `t`, dipakai sampel alat yang sama di jendela **(t − 10 menit, t]**, termasuk sampel itu sendiri:

1. Kalau ada **≥ 12** sampel debu dengan `fan_duty_percent ≤ 30`, nilai diam = **median** sampel tersebut.
2. Kalau tidak, dan ada **≥ 6** sampel debu, nilai diam = **persentil ke-20** semua sampel debu di jendela (cadangan saat kipas terus kencang).
3. Kalau tidak, nilai diam = `null` (misalnya ±30 detik pertama setelah alat menyala).

Lalu `dust_rise_ugm3 = max(0, dust_outlet_ugm3 − nilai diam)` dan `dust_idle_ugm3 = nilai diam`, keduanya dibulatkan 1 desimal. Persentil memakai interpolasi linear, sama dengan `percentile_cont` di PostgreSQL. Pada data expo, nilai diam berada di 49–60 µg/m³ (median 52,7), dan kenaikan saat kipas ≤ 30 % bermedian 0 (p90 4,4 µg/m³).

**Catatan pemakaian.**
- Kenaikan adalah **perkiraan** dari data 10 menit terakhir. Angkanya bisa berbeda beberapa µg/m³ dari OLED, karena OLED memakai acuan ruangan versinya sendiri.
- **Data mentah tidak diubah.** `dust_outlet_ugm3` di basis data dan di semua API tetap nilai dari sensor. Nilai diam dan kenaikan dihitung saat dibaca (`GET /api/sensor`, `GET /api/overview`, ekspor Excel). Ekspor Excel memuat ketiganya: debu mentah, nilai diam, dan kenaikan.
- **Tren harian memakai nilai diam harian**, bukan jendela 10 menit: median debu saat duty ≤ 30 % sepanjang hari. Puncak kenaikan harian = puncak debu mentah hari itu − nilai diam harian. Hari yang sudah diringkas per jam (`sensor_hourly`) tidak menyimpan sampel per 5 detik, jadi tidak punya nilai ini (`null`).
- **Email peringatan** menampilkan nilai mentah ("Debu outlet (nilai mentah sensor)"), supaya jalur `POST /api/sensor` tidak bertambah query.
- Uji perhitungan tanpa basis data: `npx tsx scripts/check-dust.ts`.

## Rekomendasi tindakan

Dashboard memberi saran tindakan dari data yang sudah tersimpan, supaya pengelola lab tidak perlu menafsirkan angka mentah untuk tahu apa yang harus dilakukan. Rekomendasi dihitung di server dan tidak mengubah `air_status` dari ESP32. Hasilnya tampil di bagian **Rekomendasi** dashboard detail, sebagai satu baris di setiap kartu Ringkasan Lab, dan dijelaskan untuk pengguna di `/panduan.html`.

Logika murninya ada di `lib/recommendations-core.ts` (tanpa basis data, diuji dengan `npx tsx scripts/check-recommendations.ts`). Kuerinya ada di `lib/recommendations.ts`, dan API-nya di [`GET /api/recommendations`](#get-apirecommendations--rekomendasi-tindakan-per-alat).

**Tiga aturan**

| Kategori | Kode | Tingkat | Kapan muncul |
|---|---|---|---|
| Filter | `filter_install_unknown` | info | `filter_installed_at` belum dicatat, jadi umur filter tidak bisa dihitung. |
| Filter | `filter_prepare` | sedang | Pemakaian filter ≥ 90 % dan < 100 %. |
| Filter | `filter_replace` | tinggi | Pemakaian filter ≥ 100 %. |
| Ruangan | `room_residue` | sedang / tinggi | Alat online, dan dalam 10 menit terakhir ada ≥ 60 sampel, ≥ 80 % sampel berstatus bukan AMAN, dan rata-rata duty kipas ≥ 50 %. Tingkatnya tinggi kalau ≥ 50 % sampel BERBAHAYA. |
| Perawatan | `sensor_baseline_drift` | sedang | Median `tvoc_baseline_ppb` di **setiap** dari 3 hari WIB terakhir yang punya data (setelah jendela kondisi awal) berbeda > 200 ppb dari acuan, semuanya ke arah yang sama. |
| Perawatan | `sensor_idle_dust_drift` | sedang | Median debu outlet saat kipas diam (duty ≤ 30 %) selama 24 jam terakhir naik > 15 µg/m³ dari acuan. |

Urutan di respons: tinggi → sedang → info. Setiap rekomendasi membawa `reason` (alasan beserta angkanya) dan `actions` (daftar tindakan).

**Pemakaian filter** = max(jam operasi ÷ 200 jam, akumulasi debu ÷ 2.500 µg/m³·jam). Bagian yang `null` diabaikan.
- **Jam operasi** dihitung dengan `filterRuntimeHours()`, sama dengan Info Perangkat.
- **Akumulasi debu** sejak `filter_installed_at`, dihitung di SQL: Σ max(debu outlet − level diam acuan, 0) untuk sampel saat kipas menyala, × 5 detik ÷ 3600. Jam yang sudah diringkas retensi ikut diperkirakan dari `sensor_hourly`: max(rata-rata debu jam itu − level diam acuan, 0) × jumlah sampel kipas menyala. Kalau bagian ini ikut dihitung, `dust_accum_approx = true` dan dashboard menulis "(perkiraan)".
- **Level diam acuan** = median debu saat duty ≤ 30 % di jendela kondisi awal. Cadangannya median yang sama dari 24 jam terakhir. Kalau keduanya kosong, akumulasi `null` dan pemakaian filter hanya memakai jam operasi.

**Jendela kondisi awal.** Acuan untuk pemeriksaan sensor diambil dari **72 jam pertama data mentah sejak `filter_installed_at`** (`source: "after_filter_install"`). Kalau filter belum dicatat, atau data mentah sejak pemasangan sudah diringkas retensi (ada `sensor_hourly` sejak jam pemasangan), dipakai 72 jam pertama data mentah yang masih ada (`source: "earliest_raw"`). Dari jendela itu diambil median baseline TVOC dan median debu saat kipas diam. Pemeriksaan sensor hanya memakai data **setelah** jendela berakhir. Sebelum itu `reference.status = "collecting"`, rekomendasi perawatan tidak muncul, dan dashboard menulis "Data kondisi awal alat masih dikumpulkan (72 jam pertama)".

Setiap median debu diam (acuan, 24 jam terakhir, dan cadangan level diam acuan) butuh minimal **120 sampel diam**. Kalau kurang, nilainya dianggap `null`, supaya perbandingan dan akumulasi tidak dihitung dari sampel yang terlalu sedikit.

**Kondisi alat** (`health`): `tindakan` kalau ada rekomendasi tingkat tinggi di kategori filter atau perawatan, `perhatian` kalau ada tingkat sedang di kategori itu, selain itu `baik`. Kategori ruangan **tidak** ikut, karena menggambarkan kondisi ruangan, bukan kondisi alat.

**Pengaturan awal.** Semua angka disimpan di satu tempat, konstanta `RECOMMENDATION` di `lib/recommendations-core.ts`, dan ikut dikirim lewat `/api/config` sehingga dashboard dan halaman Panduan otomatis mengikuti. Nilainya **pengaturan awal**, belum hasil uji umur filter, dan bisa disesuaikan.

| Konstanta | Nilai | Keterangan |
|---|---|---|
| `filter_life_hours` | 200 | Batas jam operasi filter. |
| `filter_dust_accum_max` | 2.500 | Batas akumulasi kenaikan debu outlet (µg/m³·jam). Pada data Capstone Expo 6–7 Nov 2026, debu terakumulasi ±11,6 µg/m³·jam per jam kipas menyala, jadi 2.500 setara ±200 jam pemakaian serupa. |
| `filter_warn_ratio` | 0,9 | Mulai "Siapkan filter pengganti". |
| `residue_window_min` | 10 | Jendela pemeriksaan pencemar tersisa (menit). |
| `residue_min_samples` | 60 | Minimal sampel di jendela itu. |
| `residue_bad_share` | 0,8 | Porsi sampel bukan AMAN. |
| `residue_danger_share` | 0,5 | Porsi sampel BERBAHAYA untuk tingkat tinggi. |
| `residue_min_duty` | 50 | Minimal rata-rata duty kipas (%). |
| `ref_window_hours` | 72 | Panjang jendela kondisi awal (jam). |
| `drift_days` | 3 | Jumlah hari WIB terakhir yang harus sama-sama bergeser. |
| `baseline_drift_ppb` | 200 | Batas pergeseran baseline TVOC. Baseline berubah cukup besar antarhari karena ikut udara ruangan (median 6 Nov ±239 ppb, 7 Nov ±395 ppb), jadi ambangnya dibuat besar dan harus terjadi beberapa hari berturut-turut. |
| `idle_dust_drift_ugm3` | 15 | Batas kenaikan debu outlet saat diam (µg/m³). Pada expo, level diam bermedian 52,7 µg/m³ (IQR 50,8–54,8). |
| `idle_duty_max` | 30 | Duty (%) yang dianggap kipas diam, sama dengan `DUST_RISE.idle_duty_max`. |
| `idle_min_samples` | 120 | Minimal sampel diam untuk setiap median debu diam. |
| `cache_ms` | 60.000 | Lama hasil disimpan di memori server. |

**Query dan cache.**
- Semua median (`percentile_cont(0.5) WITHIN GROUP (…)`) dan jumlah dihitung di SQL dengan rentang `(device_id, recorded_at)`, jadi data mentah tidak dimuat ke JavaScript. Baseline harian memakai kueri rekursif yang mencari 3 hari terakhir lewat index, sehingga 60 hari data mentah tidak dipindai seluruhnya.
- Hasil per alat disimpan di memori server selama **60 detik**. Cache alat itu dihapus saat filter dicatat diganti, dan hasil lama juga tidak dipakai kalau `filter_installed_at` atau `inlet_distance_cm` berubah. Pemeriksaan kedua ini penting di Vercel, karena setiap instance punya memorinya sendiri.
- Halaman memuat ulang rekomendasi setiap 60 detik, tidak ikut polling 5 detik.

Untuk melihat semua rekomendasi tanpa alat asli, pakai [data simulasi untuk rekomendasi](#data-simulasi-untuk-rekomendasi).

## Stack

- **Next.js 16** (App Router). Route Handlers ada di `app/api/*`.
- **Prisma** + **PostgreSQL** (Supabase).
- **Nodemailer** untuk notifikasi email.
- Frontend berupa HTML/CSS/JS murni di `public/` (`lab.html`, `index.html`, `logs.html`, `trends.html`, `devices.html`, `accounts.html`, `login.html`, `panduan.html`), dengan gaya bersama di `public/epen.css` dan helper JavaScript bersama di `public/epen.js` (tema, format angka/waktu WIB, `api()`, modal konfirmasi). Grafiknya SVG buatan sendiri, tanpa library chart. Halaman mengambil data baru dengan polling tiap 5 detik.

## Menjalankan secara lokal

Kebutuhan: Node.js 20+ dan database PostgreSQL (Supabase).

```bash
npm install                 # juga menjalankan `prisma generate`
cp .env.example .env        # lalu isi nilainya, lihat tabel di bawah
npx prisma db push          # sinkronkan skema ke database
npm run db:seed             # 1 user, 1 device, ±3 jam data historis (--devices=N untuk N alat)
npm run dev                 # http://localhost:3000
npm run simulate            # terminal lain: kirim data seperti ESP32 tiap 5 detik (--all untuk semua alat)
```

| Script | Fungsi |
|---|---|
| `npm run dev` | Server development |
| `npm run build` | `prisma generate` lalu `next build` |
| `npm start` | Menjalankan hasil build |
| `npm run db:push` | Sinkronkan `prisma/schema.prisma` ke database |
| `npm run db:studio` | Membuka Prisma Studio di http://localhost:5555 |
| `npm run db:generate` | Generate ulang Prisma Client |
| `npm run db:seed` | Isi data awal untuk pengujian |
| `npm run db:seed:demo` | Isi 5 alat simulasi yang memicu setiap rekomendasi (lihat [Data simulasi untuk rekomendasi](#data-simulasi-untuk-rekomendasi)) |
| `npm run simulate` | Jalankan simulator ESP32 |
| `npm run db:retention` | Ringkas data mentah lama per jam lalu hapus (lihat [Retensi data](#retensi-data)) |
| `npm run user:add` | Buat akun Pengelola Lab atau reset password (lihat [Login dan akun](#login-dan-akun)) |
| `npm run device:add` | Daftarkan alat lewat terminal (cadangan untuk halaman Kelola Alat, lihat [Mendaftarkan alat](#mendaftarkan-alat)) |

Halaman:
- `/` → dialihkan ke `/lab.html` (Ringkasan Lab)
- `/index.html?device=<id>` → dashboard detail satu alat (tanpa `?device=`, yang dibuka adalah alat pertama)
- `/logs.html?device=<id>` → log data lengkap satu alat
- `/trends.html?device=<id>&days=30` → tren jangka panjang satu alat (`days` = 7, 30, atau 90)
- `/panduan.html` → panduan pengguna (cara memakai alat, arti status, rekomendasi, dan satuan)

> **Dependencies.** Yang dibutuhkan saat aplikasi berjalan ada di `dependencies` (`next`, `react`, `@prisma/client`, `exceljs`, `nodemailer`, `dotenv`). Alat build dan pengembangan ada di `devDependencies`: `prisma` (CLI untuk `prisma generate` dan `db push`), `typescript`, `@types/*`, dan `tsx`. Vercel memasang `devDependencies` saat build, jadi `postinstall`/`build` tetap bisa menjalankan `prisma generate`. Jangan set `NPM_CONFIG_PRODUCTION=true` atau perintah install `--omit=dev` di project Vercel, karena `prisma` CLI tidak akan terpasang.

> **Windows: `EPERM: operation not permitted, rename ... query_engine-windows.dll.node`** saat `npm run build` atau `npm install`. Artinya file engine Prisma sedang dipakai proses lain. Hentikan dulu `npm run dev`, `npm run simulate`, dan Prisma Studio, lalu ulangi perintahnya.

## Seed data

```bash
npm run db:seed                   # 1 alat
npm run db:seed -- --devices=4    # 4 alat (maksimal 20)
```

Seed membuat:
- akun Pengelola Lab `admin@epen.local`. Kalau akun ini belum ada, password-nya dibuat acak dan **hanya ditampilkan sekali** di terminal. Kalau sudah ada, password tidak diubah.
- device `Epen Meja 1` … `Epen Meja N` di `Lab DTETI` dengan `inlet_distance_cm = 5`. MAC address-nya `24:6F:28:00:00:01`, `…:02`, dan seterusnya.
- ±2.160 log per alat (3 jam × interval 5 detik) yang berakhir di waktu sekarang. `filter_installed_at` diisi dengan waktu awal data.

Di akhir, seed mencetak `device_id` setiap alat dan perintah simulator yang siap disalin. Seed aman dijalankan ulang: user dan device di-upsert, log dan ringkasan lama milik device itu dihapus, dan `last_alert_at` direset supaya alur email bisa diuji dari awal. Alat hasil seed sebelumnya yang tidak termasuk N dinonaktifkan, jadi tidak muncul di Ringkasan Lab.

> **Perhatian:** lokal dan Production memakai database Supabase yang sama. Seed juga mengubah data yang terlihat di `capstone-e-07.vercel.app`.

### Data simulasi untuk rekomendasi

Rekomendasi filter dan perawatan sensor butuh data ratusan jam atau beberapa hari, jadi fitur ini diperiksa dengan uji logika (`scripts/check-recommendations.ts`) dan data simulasi yang memicu setiap rekomendasi.

```bash
npm run db:seed:demo                       # hanya menampilkan host basis data dan peringatan, tidak mengubah apa pun
npm run db:seed:demo -- --yes              # isi 5 alat simulasi
npm run db:seed:demo -- --cleanup --yes    # hapus semua alat simulasi beserta datanya
```

> **Peringatan:** skrip menulis alat dan ribuan baris data ke basis data di `DATABASE_URL`, dan menolak berjalan tanpa `--yes`. Sebaiknya jalankan di basis data pengembangan, bukan basis data yang dipakai alat asli. Kalau terpaksa memakai basis data yang sama, hapus lagi dengan `--cleanup` setelah selesai.

Semua alat simulasi bernama berawalan `[SIMULASI]`, berlokasi "Data simulasi", ber-MAC `24:6F:28:00:01:01` … `:05`, dan dimiliki akun pengelola aktif pertama. Data mentahnya dibuat dengan `DeviceSimulator` (skenario `normal`), lalu baseline TVOC dan debu outlet digeser ke nilai yang diminta. TVOC mentah, Kalman, dan baseline digeser bersama, jadi status fuzzy tidak berubah.

| Alat | Data | Rekomendasi yang diharapkan |
|---|---|---|
| `[SIMULASI] Filter perlu diganti` | Filter dipasang 12 hari lalu; 205 jam kipas menyala di `sensor_hourly` (debu rata-rata ±65 µg/m³) + 3 jam data mentah | `filter_replace` · Perlu tindakan |
| `[SIMULASI] Siapkan filter pengganti` | Sama, tetapi 185 jam | `filter_prepare` · Perlu perhatian |
| `[SIMULASI] Sensor bergeser` | Filter dipasang 7 hari lalu; 2 jam data per hari. Tiga hari pertama baseline ±240 ppb dan debu diam ±52 µg/m³, tiga hari terakhir ±480 ppb dan ±70 µg/m³ | `sensor_baseline_drift`, `sensor_idle_dust_drift` · Perlu perhatian |
| `[SIMULASI] Pencemar tersisa` | Hanya didaftarkan (filter baru). Datanya dikirim lewat simulator skenario `residue` | `room_residue` (tinggi) setelah ±8–10 menit simulator berjalan · kondisi alat tetap Baik |
| `[SIMULASI] Normal` | Filter baru; 3 jam data mentah normal | tidak ada · Baik |

- Di akhir, skrip mencetak `device_id` tiap alat, rekomendasi yang diharapkan, dan perintah simulator untuk alat "Pencemar tersisa":
  ```bash
  npm run simulate -- --device=<id Pencemar tersisa> --scenario=residue
  ```
  Biarkan simulator tetap berjalan selama mengambil screenshot. Kalau dihentikan, alat menjadi offline dan rekomendasinya hilang. Simulator mengirim lewat `POST /api/sensor`, jadi **email peringatan ikut terkirim** ke `ALERT_EMAIL_TO`. Kosongkan variabel itu di `.env` lokal kalau tidak ingin ada email.
- Aman dijalankan ulang: alat yang sudah ada dipakai lagi berdasarkan MAC (`device_id` tetap), lalu log dan ringkasan per jamnya dihapus sebelum diisi ulang.
- Alat baru dicatat sebagai "mendaftarkan alat" dan `--cleanup` dicatat sebagai "menghapus permanen alat" di [riwayat aktivitas](#riwayat-aktivitas), atas nama akun pengelola aktif pertama.
- Alat yang datanya diisi langsung (tanpa simulator) tampil **OFFLINE** di Ringkasan Lab. Rekomendasinya tetap muncul.

## Mendaftarkan alat

Firmware mengirim `mac_address` (format `24:6F:28:AB:CD:EF`, tercetak di Serial Monitor) sebagai identitas, jadi firmware semua alat bisa identik. Setiap MAC harus didaftarkan dulu.

**Lewat UI — halaman Kelola Alat (`/devices.html`, khusus Pengelola Lab)**

Setelah login, buka tautan **Kelola Alat** (ikon roda gigi) di topbar.

1. Nyalakan alat yang belum terdaftar. Data darinya ditolak `404`, tapi MAC-nya tercatat dan muncul di panel **Alat baru terdeteksi** dalam ±5–10 detik, dengan titik hijau kalau alat sedang mengirim data.
2. Klik **Daftarkan**. MAC terisi otomatis di form, jadi cukup isi nama (lokasi default `Lab DTETI`, jarak inlet default 5 cm).
3. Klik **Daftarkan alat**. Kiriman berikutnya dari alat itu langsung diterima dan alatnya muncul di Ringkasan Lab.

Di halaman yang sama:
- **Tambah alat manual:** isi MAC dari Serial Monitor kalau alatnya belum dinyalakan.
- **Ubah:** nama, lokasi, jarak inlet, atau MAC (misalnya memperbaiki salah ketik).
- **Nonaktifkan / Aktifkan:** alat nonaktif tidak tampil di Ringkasan Lab dan datanya ditolak, tapi data lamanya tetap tersimpan. Pakai ini untuk alat dummy hasil seed.
- **Hapus:** hanya muncul untuk alat **nonaktif**. Alat dihapus permanen beserta semua log dan ringkasan per jamnya, setelah mengetik nama alat di modal konfirmasi. Tindakan ini tidak bisa dibatalkan, jadi ekspor dulu data yang masih diperlukan. Kalau alat yang dihapus masih menyala, MAC-nya muncul lagi di "Alat baru terdeteksi".
- **Abaikan:** menghapus MAC dari daftar "Alat baru terdeteksi" (misalnya alat uji milik orang lain). Kalau alat itu masih mengirim data, MAC-nya akan muncul lagi.

**Lewat terminal (cadangan)**

```bash
npm run device:add -- --mac=24:6F:28:AB:CD:EF --name="Epen Meja 1"
npm run device:add -- --mac=24:6F:28:AB:CD:EF --name="Epen Meja 1" --location="Lab DTETI" --inlet=5
```

Kalau MAC sudah terdaftar, script memperbarui nama, lokasi, dan jarak inlet, lalu mengaktifkan kembali alatnya. Input diperiksa dengan fungsi yang sama dengan API Kelola Alat (`parseDeviceInput`): nama dan lokasi maksimal 60 karakter, inlet > 0 dan ≤ 100 cm. Lokasi dan inlet yang tidak diisi memakai nilai bawaan yang sama (Lab DTETI, 5 cm). Input yang ditolak tidak menyentuh database.

## Simulator ESP32

Hardware belum tersambung, jadi pengujian memakai simulator yang mengirim `POST /api/sensor` tiap 5 detik dengan payload sesuai [API Contract](#api-contract).

```bash
npm run simulate                                     # skenario normal, device aktif pertama
npm run simulate -- --scenario=spike
npm run simulate -- --scenario=offline --device=<uuid> --url=http://localhost:3000
npm run simulate -- --all                                    # semua alat aktif
npm run simulate -- --all --scenario=normal,spike,offline    # skenario dibagi bergiliran ke tiap alat
```

| Opsi | Default | Keterangan |
|---|---|---|
| `--scenario` | `normal` | `normal`, `spike`, `offline`, atau `residue`. Bisa beberapa, dipisah koma, dan dibagikan bergiliran ke tiap alat. |
| `--device` | device aktif pertama di database | UUID device tujuan. Bisa beberapa, dipisah koma. |
| `--all` | — | Jalankan satu ESP32 virtual untuk setiap device aktif. |
| `--url` | `http://localhost:3000` | Alamat server, misalnya `https://capstone-e-07.vercel.app` |

Dengan beberapa alat, setiap baris log diberi awalan nama alat, dan waktu kirim antaralat digeser supaya request tidak datang bersamaan.

`API_KEY` dibaca dari `.env`.

| Skenario | Perilaku | Dipakai untuk menguji |
|---|---|---|
| `normal` | Siklus menyolder biasa: satu sesi 40–120 detik setiap ±2–5 menit, sesekali masuk WASPADA/BERBAHAYA. Debu outlet rendah (±8 µg/m³). | Tampilan normal, grafik, statistik |
| `spike` | Asap jauh lebih pekat dan sering, sebagian besar BERBAHAYA. Filter dibuat lebih bocor (debu outlet ±26 µg/m³). | Banner merah, email alert dan eskalasi, debu outlet tinggi |
| `offline` | Seperti `normal`, tapi tiap 60 detik berhenti mengirim selama 30 detik. | Indikator TERHUBUNG/OFFLINE |
| `residue` | Asap pekat bertahan: sesi menyolder 5–10 menit dengan jeda 5–15 detik dan puncak 1.000–1.400 ppb. Setelah pemanasan, status hampir terus WASPADA/BERBAHAYA dan duty kipas ±75–100 %. | Rekomendasi `room_residue` (muncul ±8–10 menit setelah simulator berjalan) |

Simulator di `scripts/lib/simulation.ts` terdiri dari dua bagian.

**1. Port firmware (sama persis dengan alat).** Logika firmware disalin langsung dari `epen_core.c`, `epen_kalman.c`, `epen_fuzzy.c`, `epen_config.h`, dan `send_to_dashboard()` di `Epen.ino`. Simulator berjalan **per 1 detik** seperti firmware dan mengirim payload tiap 5 detik. Untuk masukan sensor yang sama, hasilnya identik dengan alat sungguhan:
- **Fase:** pemanasan 15 detik (SGP30 = 0), lalu rekam baseline TVOC dan suhu selama 30 detik. Rekaman diulang kalau suhu naik ≥ 0,5 °C di tengah perekaman.
- **Pemicu menyolder:** `u = 1` kalau suhu naik ≥ 0,5 °C di atas acuan suhu (suhu terendah 60 detik terakhir, dirata-rata per 10 detik), dan kembali 0 kalau selisihnya < 0,3 °C.
- **Kalman 1-state** dalam mg/m³ di atas baseline, dengan model proses menuju 1,54 mg/m³ (τ naik 73 s, τ turun 37 s), Q = 0,001, R = 0,0034, dan ramalan 5 detik (`x5`).
- **Fuzzy Sugeno** 2 masukan (x̂ dan delta = x5 − x̂, 9 aturan, AND = MIN), sesuai Bab 4 C-501. Keanggotaan x̂: Bersih penuh sampai 0,30 mg/m³, Sedang penuh di 0,65 mg/m³, Kotor penuh mulai 1,00 mg/m³.
- **Status** dari kelas keanggotaan x̂ terbesar (batas 0,475 dan 0,825 mg/m³ = baseline + 206,97 / 359,48 ppb). Payload: `tvoc_kalman_ppb = baseline + x̂ / 0,002295`, dan duty = PWM yang dibulatkan.
- Kalau firmware berubah, samakan konstanta `FW` dan fungsi-fungsi di bagian ini.

**2. Model lingkungan (perkiraan).** Ini "dunia" yang dibaca sensor:
- Saat mulai menyolder, **suhu di sensor naik lebih dulu** (±1 °C), dan asap baru terbaca 8–20 detik kemudian. Karena itu kipas bisa naik ke ±50 % sebelum asap terdeteksi, sama seperti alat sungguhan.
- Kipas menyedot sebagian asap (makin kencang, konsentrasi di sensor makin rendah) dan mempercepat hilangnya asap setelah selesai menyolder.
- Suhu ruangan dianggap lab ber-AC (variasi harian ±0,3 °C). TVOC latar 40–110 ppb bergeser pelan, noise Gaussian. RPM mengikuti duty dengan inersia, dan debu outlet berasal dari partikel yang lolos HEPA.
- **Identitas lewat `mac_address`**, sama seperti firmware.

## Login dan akun

Hanya ada satu jenis akun, **Pengelola Lab** (aslab, PIC alat, atau tim Epen), jadi server tidak memeriksa role: akun yang login dan aktif boleh melakukan semua aksi pengelola. Kolom `users.role` di database tidak dipakai aplikasi (selalu `pengelola`) dan dibiarkan supaya tidak perlu migrasi. Pengunjung tanpa login tetap bisa melihat Ringkasan Lab, dashboard detail (termasuk rekomendasi), halaman log, tren, dan Panduan.

| Aksi | Tanpa login | Pengelola Lab |
|---|---|---|
| Ringkasan Lab, dashboard detail (termasuk rekomendasi), halaman log, tren, Panduan | ✅ | ✅ |
| Catat penggantian filter | ❌ | ✅ |
| Kelola Alat (daftarkan, ubah, nonaktifkan, hapus alat nonaktif) | ❌ | ✅ |
| Kelola Akun (buat akun, reset password, nonaktifkan, ganti password sendiri) | ❌ | ✅ |
| Ekspor Excel | ❌ | ✅ |

**Kelola Akun (`/accounts.html`)**, bisa dibuka dari tab di halaman Kelola Alat atau dengan mengklik nama di topbar:
- Semua Pengelola Lab boleh membuat akun, mereset password, mengubah nama, dan menonaktifkan/mengaktifkan akun pengelola lain.
- Password akun baru dan hasil reset **dibuat acak oleh server dan hanya ditampilkan sekali** (dengan tombol Salin). Kirim ke pemilik akun lewat jalur pribadi.
- **Password acak itu sementara** (`users.must_change_password`). Saat pemilik akun masuk, halaman login langsung menampilkan langkah "Buat password baru" (password sementara yang baru diketik dipakai ulang, tidak perlu diketik dua kali). Sampai password diganti, **server menolak semua aksi pengelola** dengan `403` (`code: "must_change_password"`), dan setiap halaman yang dibuka mengarahkan kembali ke langkah itu. Halaman pemantauan tetap bisa dibuka setelah memilih "Keluar, ganti nanti". Di daftar akun, akun seperti ini ditandai "Password sementara". Berlaku juga untuk akun dari `npm run user:add` dan akun admin seed.
- **Ganti password sendiri** butuh password saat ini (password baru 10–128 karakter). Password saat ini yang salah dihitung sebagai login gagal di rate limit yang sama.
- Akun **tidak bisa dihapus**, hanya dinonaktifkan. Menghapus user ikut menghapus alat yang ia daftarkan beserta semua lognya (`onDelete: Cascade`). Akun nonaktif tidak bisa masuk; setelah password benar, login membalas `403` "Akun ini dinonaktifkan".
- Pengaman: tidak bisa menonaktifkan atau mereset akun sendiri dari daftar, dan perubahan berjalan dalam transaksi *serializable*, jadi dua pengelola yang saling menonaktifkan bersamaan tidak bisa menyisakan nol akun aktif.

Script tetap ada untuk akun pertama, atau kalau semua akun terkunci/lupa password:

```bash
npm run user:add -- --email=aslab@ugm.ac.id --name="Nama Aslab"   # akun baru
npm run user:add -- --email=aslab@ugm.ac.id                       # reset password (dan aktifkan lagi) akun yang ada
```

Password dibuat acak, **hanya ditampilkan sekali**, dan tidak perlu diketik di terminal, jadi tidak tersimpan di riwayat shell. Email dan nama diperiksa dengan fungsi yang sama dengan API Kelola Akun (`parseEmail`, `parseText`): email maksimal 120 karakter, nama maksimal 60 karakter. Jadi script tidak bisa membuat akun yang ditolak lewat halaman, dan input yang ditolak tidak menyentuh database.

Cara kerja sesi:
- Setelah login, browser menyimpan cookie `epen_session` (`HttpOnly`, `SameSite=Lax`, `Secure` di Production) yang berlaku **maksimal 7 hari** sejak login (tidak diperpanjang).
- **Keluar otomatis setelah 30 menit tidak aktif** (`SESSION_IDLE_SEC` di `lib/auth.ts`), karena dashboard dipakai di komputer lab bersama:
  - Cookie menyimpan waktu aktivitas terakhir. Server menolak sesi yang tidak aktif lebih dari 30 menit (+2 menit kelonggaran), walau cookie-nya masih ada.
  - Klik, ketik, scroll, atau sentuh di halaman mana pun dihitung sebagai aktivitas. `auth.js` mengirim ping ke `GET /api/auth/me` paling sering sekali per menit, dan hanya route itu yang memperbarui waktu aktivitas di cookie. Aktivitas di satu tab berlaku untuk semua tab (lewat `localStorage`).
  - Satu menit sebelum habis muncul peringatan dengan hitung mundur dan tombol **Tetap masuk**. Kalau tidak ada respons, browser keluar sendiri, halaman dimuat ulang dalam tampilan publik, dan muncul keterangan "Sesi pengelola berakhir otomatis setelah 30 menit tidak aktif".
  - Sekadar membiarkan dashboard terbuka (polling data otomatis) **tidak** dihitung sebagai aktivitas.
- Cookie membawa versi sesi (`users.session_version`). Versi itu naik saat password diganti/direset atau akun dinonaktifkan, sehingga **semua sesi lama akun itu langsung berakhir**. Saat ganti password sendiri, perangkat yang dipakai langsung diberi cookie baru dan tetap masuk. Cookie format lama (tanpa versi sesi atau waktu aktivitas) tidak berlaku lagi, jadi penggunanya perlu masuk ulang.
- Isi cookie ditandatangani HMAC-SHA256 dengan `SESSION_SECRET`, jadi tidak bisa dipalsukan. Mengganti `SESSION_SECRET` membuat semua sesi yang ada tidak berlaku.
- Password disimpan sebagai hash scrypt (modul `crypto` bawaan Node, tanpa dependency tambahan).
- Login yang gagal dijeda ±0,6 detik untuk memperlambat tebakan password.
- **Rate limit login** (`lib/rate-limit.ts`): hanya percobaan **gagal** yang dihitung, dalam jendela geser 15 menit:
  - maksimal **10 gagal per IP**, untuk menahan tebakan dari satu komputer atau jaringan;
  - maksimal **20 gagal per email**, dari IP mana pun, untuk menahan serangan ke satu akun dari banyak komputer.

  Kalau salah satu batas terlewati, server membalas `429` dengan header `Retry-After` dan `retry_after_sec`, **tanpa memeriksa password**. Halaman login menonaktifkan tombol Masuk dengan hitung mundur. Saat tinggal 3 percobaan, pesan error menyebut sisa percobaan. Kunci terbuka sendiri begitu percobaan lama keluar dari jendela 15 menit. Login berhasil menghapus catatan gagal email itu.
- Penghitung disimpan di tabel `login_failures` (bukan memori), karena di Vercel setiap request bisa ditangani instance serverless yang berbeda. Catatan lebih dari 1 hari dibersihkan oleh cron retensi harian.
- Keterbatasan: karena dihitung per IP, pengguna di balik IP yang sama (misalnya Wi-Fi kampus) berbagi kuota 10 percobaan gagal. Angka batas bisa diubah di `LOGIN_LIMIT`.
- **Buka blokir lewat UI**: kartu "Login gagal & blokir" di Kelola Akun menampilkan percobaan gagal 15 menit terakhir per email (dengan nama akunnya kalau terdaftar) dan per IP (ditandai kalau itu IP Anda), lengkap dengan jumlah/batas dan jam kunci terbuka. Tombol **Buka blokir** / **Reset hitungan** menghapus catatan gagal email atau IP itu, dan dicatat di riwayat aktivitas. Berguna saat satu pengguna salah password berkali-kali dan ikut mengunci semua orang di Wi-Fi yang sama.

### Riwayat aktivitas

Aksi pengelola disimpan di tabel `activity_logs` dan ditampilkan di kartu **Riwayat aktivitas** di Kelola Akun (terbaru di atas, 30 per halaman, tombol "Muat lebih banyak"). Disimpan di database karena log runtime Vercel tidak bertahan lama.

| Kelompok | Aksi yang dicatat |
|---|---|
| Akun | buat akun, ubah nama, aktifkan/nonaktifkan, reset password (termasuk lewat `npm run user:add`, pelaku "Script user:add"), ganti password sendiri |
| Alat | daftarkan, ubah (field yang berubah), aktifkan/nonaktifkan, hapus permanen (jumlah log ikut terhapus), abaikan MAC, catat penggantian filter |
| Data | hapus data per rentang (alat, rentang, jumlah baris), ekspor Excel yang berhasil (alat, rentang, jumlah baris) |
| Login | buka blokir IP/email |

- Nama dan email pelaku serta nama target disimpan sebagai teks, jadi riwayat tetap terbaca walau alat sudah dihapus atau akun dinonaktifkan.
- Pencatatan tidak pernah membatalkan aksinya: kalau menulis riwayat gagal, aksinya tetap berhasil dan kegagalan ditulis ke log server.
- Tidak ada password, hash, atau isi data sensor di riwayat. Riwayat tidak bisa diubah atau dihapus dari UI, dan tidak ikut dibersihkan cron retensi (volumenya sangat kecil).

## Retensi data

Data mentah dikirim tiap 5 detik, yaitu 17.280 baris per hari per device kalau alat menyala terus. Supaya database tidak penuh, data mentah yang lebih tua dari **60 hari** (`RAW_RETENTION_DAYS` di `lib/sensor.ts`) diringkas per jam ke tabel `sensor_hourly`, lalu dihapus dari `sensor_logs`. Logikanya ada di `lib/retention.ts` dan dipakai bersama oleh cron dan script manual.

**Otomatis (Production): Vercel Cron**

`vercel.json` menjadwalkan `GET /api/cron/retention` **setiap hari pukul 19.00 UTC (02.00 WIB)**, saat lab sepi.

- Endpoint hanya berjalan kalau header `Authorization: Bearer <CRON_SECRET>` cocok. Vercel mengirim header ini otomatis kalau env `CRON_SECRET` diset di project. Tanpa `CRON_SECRET`, endpoint menolak berjalan (`500`) dan mencatatnya di log.
- Hasilnya tercatat di log Vercel, misalnya `[cron/retention] 17280 log < … → 24 ringkasan, 17280 dihapus (850 ms)`. Riwayat eksekusi ada di *Vercel → Project → Settings → Cron Jobs*.
- Cek manual tanpa mengubah data:
  ```bash
  curl -H "Authorization: Bearer <CRON_SECRET>" "https://capstone-e-07.vercel.app/api/cron/retention?dry_run=1"
  ```
- Di paket Vercel Hobby, cron boleh berjalan maksimal sekali sehari dan waktunya bisa meleset dalam rentang jam yang sama. Itu cukup untuk retensi.

**Manual**

```bash
npm run db:retention -- --dry-run     # lihat apa yang akan diproses, tanpa mengubah database
npm run db:retention                  # jalankan
npm run db:retention -- --days=0      # khusus pengujian: ringkas semua jam yang sudah lewat
```

- Ringkas dan hapus dijalankan dalam **satu transaksi**. Kalau salah satu gagal, tidak ada yang berubah.
- Hanya jam yang **lengkap** yang diproses, karena batasnya dibulatkan ke awal jam.
- Script **aman dijalankan berulang kali**. Kalau jam yang sama sudah pernah diringkas, hasilnya digabung, bukan diduplikasi.
- Isi setiap baris ringkasan: jumlah sampel, sampel saat kipas menyala, rata-rata dan maksimum TVOC (Kalman, atau mentah kalau Kalman kosong), maksimum TVOC mentah, rata-rata dan maksimum debu outlet, rata-rata suhu dan RH, serta jumlah sampel per status.
- `filter_runtime_hours` menjumlahkan sampel kipas menyala dari log mentah **dan** dari ringkasan per jam, jadi jam operasi filter tetap benar setelah data mentah dihapus.
- Ekspor Excel dan halaman log hanya membaca data mentah. Ekspor setiap sesi uji penting segera setelah selesai.

## Struktur folder

```
app/
  api/
    config/route.ts     GET /api/config — konfigurasi untuk frontend
    overview/route.ts   GET /api/overview — status terkini semua alat (Ringkasan Lab)
    trends/route.ts     GET /api/trends — rekap harian satu alat (halaman Tren)
    recommendations/route.ts
                        GET /api/recommendations — rekomendasi tindakan per alat
    devices/route.ts    GET /api/devices — daftar device + info filter
    devices/[id]/filter/route.ts
                        POST — catat penggantian filter
    sensor/route.ts     GET/POST /api/sensor — data sensor, ekspor Excel, alert email
    admin/devices/...   GET/POST/PATCH — Kelola Alat (khusus pengelola)
    admin/unregistered-macs/[mac]
                        DELETE — abaikan MAC dari "alat baru terdeteksi"
    admin/users/...     GET/POST/PATCH — Kelola Akun (khusus pengelola)
    admin/login-failures/route.ts
                        GET/DELETE — lihat dan buka blokir login (khusus pengelola)
    admin/activity/route.ts
                        GET — riwayat aktivitas pengelola
    auth/...            login, logout, me, password (ganti password sendiri)
    cron/retention/route.ts
                        GET — retensi data harian (Vercel Cron, dilindungi CRON_SECRET)
  layout.tsx, page.tsx  Root layout; "/" dialihkan ke /lab.html
lib/
  sensor.ts             Satu sumber konfigurasi: status, ambang relatif baseline, interval
  dust-core.ts          Nilai diam dan kenaikan debu outlet (fungsi murni + konstanta DUST_RISE)
  dust.ts               Ambil jendela 10 menit dari database lalu hitung kenaikan debu
  recommendations-core.ts
                        Aturan rekomendasi, konstanta RECOMMENDATION, dan kondisi alat (fungsi murni)
  recommendations.ts    Kueri agregat untuk rekomendasi + cache per alat 60 detik
  validation.ts         Validasi payload POST dari ESP32, input alat, dan input akun
  users.ts              Kolom akun yang aman dikirim ke frontend
  range.ts              Validasi rentang from/to (halaman log, ekspor, hapus data)
  activity.ts           Catat riwayat aktivitas pengelola (logActivity)
  devices.ts            Perhitungan jam operasi filter
  retention.ts          Retensi data (dipakai cron dan script db:retention)
  auth.ts               Sesi login (cookie bertanda tangan) dan requireUser untuk route pengelola
  password.ts           Hash dan verifikasi password (scrypt)
  rate-limit.ts         Rate limit login (percobaan gagal per IP dan per email)
  secure-compare.ts     Perbandingan secret waktu-konstan (API key, CRON_SECRET)
  email.ts              Template dan pengiriman email peringatan
  export-xlsx.ts        Susun file Excel ekspor log (kolom, format, border)
  wib.ts                Konstanta dan helper zona waktu WIB (UTC+7)
  prisma.ts             Instance Prisma Client
prisma/
  schema.prisma         Skema database (users, devices, sensor_logs, sensor_hourly, unregistered_macs, login_failures, activity_logs)
public/
  lab.html              Ringkasan Lab — semua alat dalam satu layar (halaman utama)
  index.html            Dashboard detail satu alat (HTML/CSS/JS murni, grafik SVG)
  logs.html             Halaman log + ekspor Excel
  trends.html           Tren jangka panjang (7/30/90 hari) per alat
  devices.html          Kelola Alat — daftarkan, ubah, nonaktifkan, hapus alat nonaktif (khusus pengelola)
  accounts.html         Kelola Akun — akun pengelola dan ganti password sendiri (khusus pengelola)
  login.html            Login Pengelola Lab (termasuk langkah ganti password sementara)
  panduan.html          Panduan pengguna: cara memakai alat, arti status, rekomendasi, satuan, dan akses
  epen.js               Helper bersama semua halaman: tema, $, esc, format angka/waktu WIB, api(), modal konfirmasi, keterangan satuan (i)
  auth.js               Widget Masuk/Keluar + tautan Kelola Alat untuk semua halaman (dimuat setelah epen.js)
  epen.css              Token warna/tipografi dan komponen bersama semua halaman
  manifest.webmanifest  Web app manifest (nama, ikon, warna tema, halaman awal)
scripts/
  lib/simulation.ts     Port logika firmware (Kalman, fuzzy, fase) + model lingkungan
  lib/args.ts           parseArgs() bersama untuk opsi --key=value semua script
  lib/demo-data.ts      Pembuat data 5 alat simulasi rekomendasi (tanpa database)
  seed.ts               Seed user, device, dan data historis
  seed-recommendations.ts
                        Seed alat simulasi yang memicu setiap rekomendasi (db:seed:demo)
  simulate.ts           Simulator ESP32
  retention.ts          Jalankan retensi data secara manual
  user-add.ts           Buat akun Pengelola Lab / reset password
  device-add.ts         Daftarkan alat berdasarkan MAC address
  check-dust.ts         Uji perhitungan kenaikan debu outlet (tanpa database)
  check-recommendations.ts
                        Uji aturan rekomendasi dan kondisi alat (tanpa database)
docs/
  TESTING.md            Checklist uji manual fungsional dashboard
vercel.json             Jadwal Vercel Cron (retensi data harian)
```

## Pengujian

Checklist uji manual, yaitu matriks uji fungsional dashboard, ada di [`docs/TESTING.md`](docs/TESTING.md).

Uji otomatis tanpa basis data:
- Perhitungan kenaikan debu outlet: `npx tsx scripts/check-dust.ts`.
- Aturan rekomendasi dan kondisi alat: `npx tsx scripts/check-recommendations.ts`.

Rekomendasi dengan data di basis data diperiksa memakai [data simulasi untuk rekomendasi](#data-simulasi-untuk-rekomendasi) (bagian Q di `docs/TESTING.md`).

## Variabel environment

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | ✅ | Connection string Supabase dalam *transaction mode* (port 6543, `?pgbouncer=true`). Dipakai saat aplikasi berjalan. |
| `DIRECT_URL` | ✅ | Connection string *direct* (port 5432). Dipakai Prisma untuk `db push` atau migrasi. |
| `API_KEY` | ✅ | Kunci rahasia yang harus dikirim ESP32 di header `x-api-key`. |
| `SESSION_SECRET` | ✅ | Kunci penandatangan cookie login, minimal 32 karakter acak. Buat dengan `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Tanpa variabel ini, login dan aksi Pengelola gagal, tapi halaman pemantauan tetap jalan. |
| `CRON_SECRET` | ✅** | Kunci untuk Vercel Cron retensi data harian, minimal 32 karakter acak (buat dengan perintah yang sama). Vercel mengirimnya otomatis sebagai `Authorization: Bearer …`. |
| `SMTP_HOST` | ✅* | Host SMTP, misalnya `smtp.gmail.com`. |
| `SMTP_PORT` | | Default `587`. |
| `SMTP_SECURE` | | `true` untuk port 465, selain itu `false`. |
| `SMTP_USER` | ✅* | Username SMTP, juga dipakai sebagai alamat pengirim. |
| `SMTP_PASS` | ✅* | Password SMTP (untuk Gmail, pakai *App Password*). |
| `ALERT_EMAIL_TO` | | Penerima notifikasi, dipisah koma. Kalau kosong, email tidak dikirim. |

\* Wajib kalau notifikasi email ingin diaktifkan.

\*\* Wajib di Production (Vercel). Tidak perlu untuk pengembangan lokal kecuali ingin menguji endpoint cron.

---

## API Contract

> **Status:** kontrak ini **sudah disepakati dengan tim firmware** dan sudah diverifikasi terhadap kode firmware (Oktober 2026).

Semua body dan respons memakai JSON (`Content-Type: application/json`), kecuali ekspor Excel. Waktu dalam respons JSON memakai ISO 8601 UTC, misalnya `2026-10-16T03:12:45.000Z`. Waktu pembacaan (`recorded_at`) diisi oleh **server** saat data diterima, jadi ESP32 tidak perlu mengirim timestamp.

### `POST /api/sensor` — kirim data dari ESP32

ESP32 mengirim satu pembacaan setiap **5 detik** lewat **HTTPS** (`WiFiClientSecure`; HTTP biasa di-redirect 308 dan tidak diikuti untuk POST). Kontrak ini sudah disepakati dengan tim firmware.

**Header**

| Header | Nilai |
|---|---|
| `Content-Type` | `application/json` |
| `x-api-key` | Nilai `API_KEY` (wajib) |

**Body**

```json
{
  "mac_address": "24:6F:28:AB:CD:EF",
  "tvoc_raw_ppb": 412,
  "tvoc_kalman_ppb": 286,
  "tvoc_baseline_ppb": 95,
  "eco2_ppm": 640,
  "temperature_celsius": 27.4,
  "humidity_percent": 63.1,
  "dust_outlet_ugm3": 18.5,
  "air_status": "WASPADA",
  "fan_duty_percent": 83,
  "fan_rpm": 2610
}
```

| Field | Tipe | Wajib | Aturan validasi | Keterangan |
|---|---|---|---|---|
| `mac_address` | string | ✅ | Format `24:6F:28:AB:CD:EF` (huruf kecil dinormalisasi ke huruf besar). Harus terdaftar dan aktif. | Satu-satunya identitas alat, jadi firmware semua alat bisa identik. Daftarkan lewat Kelola Alat atau `npm run device:add`. |
| `tvoc_raw_ppb` | number | ✅ | Finite, ≥ 0 | TVOC mentah dari SGP30. Bernilai 0 selama 15 detik pertama (pemanasan SGP30). |
| `tvoc_kalman_ppb` | number \| null | | Finite, ≥ 0 | TVOC Kalman **absolut** (= baseline + estimasi). `null` selama pemanasan. |
| `tvoc_baseline_ppb` | number \| null | | Finite, ≥ 0 | Baseline udara bersih yang direkam saat alat menyala. `null` selama pemanasan. Dipakai untuk garis ambang. |
| `eco2_ppm` | number | ✅ | Finite, ≥ 0 | eCO₂ dari SGP30, disimpan sebagai data pelengkap |
| `temperature_celsius` | number \| null | | Finite | Suhu dari SHT31. Kirim `null` (bukan `NaN`) kalau SHT31 gagal dibaca. Data lain tetap disimpan. |
| `humidity_percent` | number \| null | | Finite, 0–100 | Kelembapan relatif dari SHT31. `null` kalau SHT31 gagal dibaca. |
| `dust_outlet_ugm3` | number \| null | | Finite, ≥ 0 | Kepadatan debu **absolut** di **outlet** (GP2Y1014AU0F), satu desimal. Firmware mengirim `null` kalau `USE_DUST 0` di `epen_config.h`. Debu yang dikurangi acuan udara ruangan hanya tampil di OLED, tidak dikirim. Disimpan apa adanya; dashboard menghitung kenaikannya saat dibaca (lihat [Debu outlet](#debu-outlet-nilai-mentah-dan-kenaikan)). |
| `air_status` | string | ✅ | `AMAN` \| `WASPADA` \| `BERBAHAYA` | Keluaran fuzzy di ESP32, disimpan apa adanya. `AMAN` selama pemanasan. |
| `fan_duty_percent` | number | ✅ | Finite, **0–100** (persen, **bukan** 0–255) | Duty kipas hasil fuzzy Sugeno (rata-rata terbobot, kontinu). 0 selama pemanasan. |
| `fan_rpm` | integer \| null | | Bilangan bulat ≥ 0 | Putaran kipas dari sinyal tacho. Firmware mengirim `null` kalau `USE_TACH 0` di `epen_config.h`. |

- `device_id` **tidak lagi diterima** sebagai identitas. Payload tanpa `mac_address` ditolak `400` ("wajib diisi"), dan `device_id` yang ikut terkirim diabaikan seperti field tak dikenal lainnya.
- Field opsional boleh dihilangkan atau diisi `null`. **Jangan kirim `NaN` atau `Infinity`**: keduanya bukan JSON yang valid, sehingga seluruh request ditolak `400 Body bukan JSON valid`. Ganti dengan `null` sebelum diserialisasi. Field yang tidak dikenal diabaikan, misalnya `fuzzy_level` dari firmware lama.
- **Fase pemanasan (±45 detik setelah alat menyala):** SGP30 pemanasan 15 detik, lalu baseline direkam 30 detik. Selama fase ini firmware mengirim `tvoc_kalman_ppb` dan `tvoc_baseline_ppb` = `null`, `air_status` = `AMAN`, dan kipas mati. Dashboard menampilkan keterangan **"Pemanasan sensor"**.
- **Ambang status di firmware relatif terhadap baseline:** WASPADA mulai **baseline + 207 ppb**, BERBAHAYA mulai **baseline + 359 ppb** (`TVOC_THRESHOLD_ABOVE_BASELINE_PPB` di `lib/sensor.ts`). Nilai ini pembulatan dari batas keputusan fuzzy firmware, yaitu **206,97** dan **359,48 ppb** (0,475 dan 0,825 mg/m³ dengan faktor 0,002295 mg/m³ per ppb). Selisihnya di bawah 1 ppb dan tidak terlihat di grafik. Kalau fungsi keanggotaan di `epen_config.h` berubah, samakan angkanya di sini. Server tidak menghitung status. Ambang ini hanya dipakai untuk garis referensi grafik.
- **Tingkat keluaran fuzzy:** 0 / 30 / 50 / 75 / 100 %. Karena keluarannya rata-rata terbobot, duty yang dikirim bisa bernilai di antaranya (misalnya 55 %). Tidak ada lagi label level.

**Respons sukses — `201 Created`**

```json
{
  "success": true,
  "id": "10482",
  "air_status": "WASPADA"
}
```

`id` dikirim sebagai string karena kolomnya `BigInt`.

**Respons error**

Semua error memakai bentuk `{ "error": string, ... }`.

| Kode | Kapan terjadi | Contoh body |
|---|---|---|
| `400` | Body bukan JSON valid | `{ "error": "Body bukan JSON valid" }` |
| `400` | Validasi gagal: field wajib kosong, tipe salah, di luar rentang, atau enum tidak valid | lihat contoh di bawah |
| `401` | Header `x-api-key` tidak ada atau salah | `{ "error": "Unauthorized" }` |
| `404` | `mac_address` belum terdaftar atau alat nonaktif. MAC yang belum terdaftar muncul di **Kelola Alat → Alat baru terdeteksi**. | `{ "error": "MAC belum terdaftar atau alat tidak aktif", "mac_address": "24:6F:28:AB:CD:EF" }` |
| `500` | Kesalahan server atau database | `{ "error": "Internal server error" }` |

Contoh `400` karena validasi gagal. Semua field yang salah dilaporkan sekaligus:

```json
{
  "error": "Validasi gagal",
  "details": [
    { "field": "humidity_percent", "message": "harus angka 0–100" },
    { "field": "air_status", "message": "harus salah satu dari AMAN, WASPADA, BERBAHAYA" }
  ]
}
```

Contoh request:

```bash
curl -X POST http://localhost:3000/api/sensor \
  -H "Content-Type: application/json" \
  -H "x-api-key: $API_KEY" \
  -d '{"mac_address":"24:6F:28:00:00:01","tvoc_raw_ppb":412,"tvoc_kalman_ppb":286,"tvoc_baseline_ppb":95,"eco2_ppm":640,"temperature_celsius":27.4,"humidity_percent":63.1,"dust_outlet_ugm3":18.5,"air_status":"WASPADA","fan_duty_percent":83,"fan_rpm":2610}'
```

**Notifikasi email**

Setiap POST yang berhasil disimpan bisa memicu email peringatan ke `ALERT_EMAIL_TO`. Email dikirim kalau `air_status` bernilai `WASPADA` atau `BERBAHAYA` **dan** salah satu kondisi berikut terpenuhi:

1. perangkat belum pernah mengirim alert (`last_alert_at` masih null), **atau**
2. alert terakhir sudah lewat **≥ 15 menit**, **atau**
3. status naik dari `WASPADA` ke `BERBAHAYA` (eskalasi tetap dikirim walaupun masih dalam masa cooldown).

Pengecekan dan pembaruan `last_alert_at` / `last_alert_status` dilakukan secara atomic dengan satu `updateMany`, jadi request yang datang bersamaan tidak mengirim email ganda. Gagal mengirim email **tidak** membuat request gagal; respons tetap `201`.

Format subject: `[EPEN BERBAHAYA] TVOC 412 ppb — <nama device>`

---

### `GET /api/sensor` — ambil data sensor

Endpoint ini punya tiga mode, ditentukan oleh query parameter.

| Query | Mode | Dipakai oleh |
|---|---|---|
| `device_id`, `limit` (default 30, maks 100) | Terbaru | Dashboard |
| `device_id`, `page` (≥ 1, 50 baris per halaman), `from`, `to` (opsional) | Pagination | Halaman log |
| `format=xlsx`, `device_id`, `from`, `to` (opsional) | Ekspor Excel | Tombol Ekspor Excel |

Data diurutkan dari `recorded_at` terbaru ke terlama, kecuali pada mode ekspor.

`from` dan `to` berupa ISO 8601 dan inklusif (`gte`/`lte` pada `recorded_at`). Keduanya boleh dikosongkan salah satu atau dua-duanya. Mode pagination dan ekspor memakai validasi yang sama, jadi `total` pada pagination selalu sama dengan jumlah baris ekspor untuk rentang yang sama. Halaman log mengirim `YYYY-MM-DDT00:00:00+07:00` dan `YYYY-MM-DDT23:59:59.999+07:00`.

**Objek log**

```json
{
  "id": "10482",
  "device_id": "uuid-perangkat",
  "tvoc_raw_ppb": 412,
  "tvoc_kalman_ppb": 286,
  "tvoc_baseline_ppb": 95,
  "eco2_ppm": 640,
  "temperature_celsius": 27.4,
  "humidity_percent": 63.1,
  "dust_outlet_ugm3": 53.4,
  "dust_idle_ugm3": 52.7,
  "dust_rise_ugm3": 0.7,
  "air_status": "WASPADA",
  "fan_duty_percent": 83,
  "fan_rpm": 2610,
  "recorded_at": "2026-10-16T03:12:45.000Z"
}
```

- `dust_outlet_ugm3` tetap nilai mentah sensor (memuat offset ±52 µg/m³ pada alat ini).
- `dust_idle_ugm3` dan `dust_rise_ugm3`: nilai diam dan kenaikan debu yang dihitung server dari jendela 10 menit (mode terbaru, pagination, dan ekspor). `null` kalau jendela belum punya cukup data atau debunya `null`. Lihat [Debu outlet: nilai mentah dan kenaikan](#debu-outlet-nilai-mentah-dan-kenaikan).

**Mode terbaru — `200 OK`**

```json
{
  "data": [ /* objek log */ ],
  "server_time": "2026-10-16T03:12:47.120Z"
}
```

`server_time` dipakai dashboard untuk menghitung umur data terakhir. Status dianggap **TERHUBUNG** kalau umur data ≤ 15 detik, selain itu **OFFLINE**.

**Mode pagination — `200 OK`**

```json
{
  "data": [ /* maks 50 objek log */ ],
  "page": 1,
  "total": 2160,
  "totalPages": 44,
  "server_time": "2026-10-16T03:12:47.120Z"
}
```

**Mode ekspor Excel — `200 OK`**

`GET /api/sensor?format=xlsx&device_id=<uuid>&from=2026-10-16T00:00:00%2B07:00&to=2026-10-16T23:59:59%2B07:00`

- `from` dan `to` berupa ISO 8601. `device_id` wajib. `format` selain `xlsx` ditolak dengan `400`.
- Ekspor yang berhasil dicatat di `activity_logs` sebagai `logs.export` (target nama alat, `detail: { from, to, exported_rows }`). Ekspor yang ditolak (`400`/`401`/`404`) tidak dicatat.
- Header respons:
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="epen-<nama-alat>-<YYYYMMDD>-<YYYYMMDD>.xlsx"`, misalnya `epen-meja-1-20261021-20261021.xlsx`
  - `X-Row-Count: <jumlah baris data>`
- Satu sheet bernama sesuai nama alat. Baris diurutkan dari waktu terlama ke terbaru.
- Format tampilan: baris judul tebal dengan teks putih di latar biru tua (`#1F3864`), baris judul dibekukan (*freeze*), dan border tipis hanya di area tabel (baris judul dan baris data). Di luar tabel tidak ada border.
- Waktu disimpan sebagai **tanggal Excel asli** dalam **WIB**, dan angka sebagai **angka asli** (bukan teks), jadi data bisa langsung diurutkan, difilter, dan dihitung. Excel menampilkan pemisah desimal sesuai pengaturan bahasa komputer.
- Maksimal **50.000 baris** (dengan interval 5 detik, setara ±69 jam data). Kalau rentang yang diminta berisi lebih dari itu, server **tidak memotong data**. Server menolak request dengan `400` supaya pengguna mempersempit rentang tanggalnya:
  ```json
  { "error": "Rentang terlalu besar: 61.240 baris (maks 50.000). Persempit rentang tanggal.", "row_count": 61240 }
  ```
- **Wajib login sebagai Pengelola Lab.** Mode terbaru dan pagination tetap publik.

| Kolom | Isi | Format |
|---|---|---|
| Waktu (WIB) | `recorded_at` + 7 jam | `yyyy-mm-dd hh:mm:ss` |
| TVOC Mentah (ppb) | `tvoc_raw_ppb` | `0` |
| TVOC Kalman (ppb) | `tvoc_kalman_ppb` | `0.0` |
| Baseline TVOC (ppb) | `tvoc_baseline_ppb` | `0` |
| eCO₂ (ppm) | `eco2_ppm` | `0` |
| Suhu (°C) | `temperature_celsius` | `0.0` |
| RH (%) | `humidity_percent` | `0.0` |
| Debu Outlet Mentah (µg/m³) | `dust_outlet_ugm3` | `0.0` |
| Nilai Diam Debu (µg/m³) | `dust_idle_ugm3` (dihitung saat ekspor) | `0.0` |
| Kenaikan Debu (µg/m³) | `dust_rise_ugm3` (dihitung saat ekspor) | `0.0` |
| Status Fuzzy | `air_status` | teks |
| Duty (%) | `fan_duty_percent` | `0` |
| RPM | `fan_rpm` | `0` |

Nilai `null` ditulis sebagai sel kosong. Karena berada di dalam tabel, sel itu tetap berborder supaya garis tabel tidak bolong.

**Error**

| Kode | Kapan terjadi |
|---|---|
| `400` | Parameter tidak valid, misalnya `page` bukan angka, `from`/`to` bukan tanggal, atau `device_id` tidak ada di mode ekspor |
| `400` | Mode ekspor: hasil lebih dari 50.000 baris (respons menyertakan `row_count`) |
| `401` | Mode ekspor tanpa login |
| `404` | Mode ekspor: `device_id` tidak terdaftar |
| `500` | Kesalahan server atau database |

---

### `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`

| Endpoint | Body | Respons |
|---|---|---|
| `POST /api/auth/login` | `{ "email": "...", "password": "..." }` | `200 { user: { id, email, full_name, must_change_password } }` dan cookie `epen_session`. Kalau `must_change_password` bernilai `true`, semua endpoint pengelola selain `POST /api/auth/password` membalas `403 { code: "must_change_password" }` sampai password diganti. `401` kalau email/password salah (pesannya sama untuk keduanya), `403` kalau password benar tapi akun nonaktif, `400` kalau body tidak lengkap, `429` saat rate limit. |
| `POST /api/auth/logout` | — | `200 { success: true }`, cookie dihapus. |
| `GET /api/auth/me` | — | `200 { user: {...}, idle_timeout_sec, password_min, password_max, email_max, text_max }` kalau login, atau sama dengan `user: null` (termasuk akun nonaktif, sesi yang dicabut, atau sudah tidak aktif > 30 menit). Batas panjang input ikut dikirim tanpa sesi karena halaman login membutuhkan batas password untuk langkah ganti password (lihat *Batas panjang input* di bawah). Sekaligus ping aktivitas: memperbarui waktu aktivitas terakhir di cookie (paling sering sekali per menit). |
| `POST /api/auth/password` | `{ "current_password": "...", "new_password": "..." }` | Wajib login; satu-satunya aksi yang boleh dengan password sementara. `200 { success: true }` dan cookie baru; sesi di perangkat lain berakhir dan tanda password sementara dihapus. `400` kalau password saat ini salah, password baru < 10 atau > 128 karakter, atau sama dengan yang lama. `429` kalau terlalu banyak salah (dihitung bersama login gagal). |

**Batas panjang input** hanya ditulis di `INPUT_LIMITS` (`lib/validation.ts`): `password_min` 10, `password_max` 128, `email_max` 120, dan `text_max` 60 (nama akun, nama dan lokasi alat). Halaman tidak menulis angkanya. `auth.js` dan `login.html` meneruskan respons `GET /api/auth/me` ke `setLimits()` di `epen.js`, yang mengisi `minlength`/`maxlength` input bertanda `data-minlength`/`data-maxlength` dan keterangan `data-password-hint`. Kalau request itu gagal, form tetap bisa dipakai tanpa pengecekan di browser, dan validasi server tetap yang menentukan.

---

### Kelola Akun — `/api/admin/users*` (khusus pengelola)

| Endpoint | Body | Respons |
|---|---|---|
| `GET /api/admin/users` | — | `200 { users: [...], me, server_time }`. Setiap user: `id, email, full_name, is_active, must_change_password, last_login, created_at` (tanpa hash password). `me` adalah id akun yang sedang login. |
| `POST /api/admin/users` | `{ email, full_name }` | `201 { user, password }`. `password` acak dan hanya muncul di respons ini. `409` kalau email sudah punya akun. |
| `PATCH /api/admin/users/:id` | Sebagian dari `{ full_name, is_active, reset_password: true }` | `200 { user }`, ditambah `password` kalau `reset_password`. Nonaktif dan reset mengakhiri semua sesi akun itu. `400` untuk menonaktifkan/mereset akun sendiri atau mengubah `email`, `404` kalau akun tidak ada, `409` kalau bentrok dengan perubahan bersamaan (coba lagi). |

| `GET /api/admin/login-failures` | — | `200 { window_min, my_ip, emails: [...], ips: [...], server_time }`. Setiap item: `key, count, limit, last_at, blocked, unlock_at`; item email juga `full_name` (atau `null` kalau bukan akun). Maksimal 50 per jenis. |
| `DELETE /api/admin/login-failures?ip=…` atau `?email=…` | — | Hapus semua catatan gagal IP/email itu: `200 { cleared }`. `400` kalau keduanya atau tidak satu pun diisi. |
| `GET /api/admin/activity?before=<id>` | — | Riwayat aktivitas terbaru dulu, 30 per halaman: `200 { data: [{ id, actor_id, actor_email, actor_name, action, target, detail, created_at }], next_before }`. `next_before` dipakai sebagai `before` untuk halaman berikutnya (`null` kalau sudah habis). |

Email dinormalisasi ke huruf kecil, maksimal 120 karakter, dan tidak bisa diubah setelah akun dibuat. Nama 1–60 karakter. Tidak ada endpoint hapus akun.

---

### Kelola Alat — `/api/admin/*` (khusus pengelola)

Semua endpoint di bawah ini wajib login sebagai Pengelola Lab (`401` tanpa login).

| Endpoint | Body | Respons |
|---|---|---|
| `GET /api/admin/devices` | — | `200 { devices: [...], unregistered: [...], server_time }`. `devices` berisi semua alat, aktif maupun nonaktif, beserta `mac_address` dan `last_seen_at`. `unregistered` berisi MAC yang mengirim data tapi belum terdaftar (`first_seen_at`, `last_seen_at`, `attempts`), maksimal 50, terbaru dulu. |
| `POST /api/admin/devices` | `{ mac_address, device_name, location?, inlet_distance_cm? }` | `201 { device }`. MAC dihapus dari daftar `unregistered`. `409` kalau MAC sudah terdaftar, `400` kalau validasi gagal. |
| `PATCH /api/admin/devices/:id` | Sebagian dari `{ mac_address, device_name, location, inlet_distance_cm, is_active }` | `200 { device }`. `409` kalau MAC dipakai alat lain, `404` kalau alat tidak ada. |
| `DELETE /api/admin/devices/:id` | `{ confirm_name }` | Hapus alat permanen beserta semua log dan ringkasan per jamnya (cascade). Hanya alat **nonaktif** (`409` kalau masih aktif). `confirm_name` wajib sama persis dengan nama alat (`400`). `200 { deleted, deleted_logs, deleted_hourly }`. Dicatat di riwayat aktivitas. |
| `DELETE /api/admin/unregistered-macs/:mac` | — | `200 { success, deleted }`. MAC dihapus dari daftar "alat baru terdeteksi". |
| `GET /api/admin/devices/:id/logs?from=&to=` | — | Pratinjau hapus data: `200 { device_name, logs, hourly, first_at, last_at }`. `from`/`to` sama seperti `GET /api/sensor` (opsional; kosong = seluruh data alat). |
| `DELETE /api/admin/devices/:id/logs?from=&to=` | `{ confirm_name }` | Hapus permanen log mentah (`recorded_at` dalam rentang) dan ringkasan per jam (`hour_start` dalam rentang). `confirm_name` wajib sama persis dengan nama alat (`400` kalau tidak). `200 { deleted_logs, deleted_hourly }`. |

Aturan validasi: MAC berformat `24:6F:28:AB:CD:EF` (huruf kecil dinormalisasi), nama dan lokasi 1–60 karakter, jarak inlet > 0 dan ≤ 100 cm. Untuk menghapus alat: nonaktifkan dulu dengan `PATCH { "is_active": false }`, lalu `DELETE`. Kalau alat yang dihapus masih menyala, MAC-nya tercatat lagi sebagai alat baru terdeteksi.

MAC dicatat ke `unregistered_macs` oleh `POST /api/sensor` setiap kali alat yang belum terdaftar mengirim data (`404`). Alat yang terdaftar tapi nonaktif **tidak** dicatat di sini.

---

### `GET /api/trends` — tren harian satu alat

`GET /api/trends?device_id=<uuid>&days=30`. Publik. `days` harus 7, 30, atau 90 (selain itu `400`), dan alat yang tidak ada dibalas `404`.

Semua hari dalam rentang selalu ada di `data`. Hari tanpa data bernilai 0/`null`.

```json
{
  "device": { "id": "uuid-perangkat", "device_name": "Epen Meja 1", "location": "Lab DTETI" },
  "days": 30, "from": "2026-09-23", "to": "2026-10-22",
  "data": [
    {
      "date": "2026-10-21",
      "active_hours": 4, "fan_hours": 3.96,
      "status_hours": { "AMAN": 2.79, "WASPADA": 0.9, "BERBAHAYA": 0.31 },
      "tvoc_avg_ppb": 197, "tvoc_max_ppb": 559.5,
      "dust_avg_ugm3": 62.3, "dust_max_ugm3": 731.3,
      "dust_idle_ugm3": 52.5, "dust_rise_max_ugm3": 678.8,
      "temperature_avg_celsius": 27.8, "humidity_avg_percent": 60.4
    }
  ],
  "summary": {
    "active_hours": 143, "fan_hours": 138.6, "waspada_hours": 25.8, "berbahaya_hours": 7.9,
    "days_with_data": 22, "tvoc_avg_ppb": 198,
    "worst_day": { "date": "2026-09-28", "berbahaya_hours": 0.75 }
  }
}
```

- **Hari dalam WIB.** Durasi = jumlah data × 5 detik, jadi waktu saat alat mati atau offline tidak terhitung.
- Rata-rata ditimbang dengan jumlah data. TVOC memakai nilai Kalman, atau nilai mentah kalau Kalman kosong.
- Data dari `sensor_logs` (masa retensi) dan `sensor_hourly` (lebih lama) digabung per hari dalam satu query. Pada data dari ringkasan per jam, rata-rata debu ditimbang dengan jumlah sampel jam itu (perkiraan).
- `dust_avg_ugm3` dan `dust_max_ugm3` adalah nilai **mentah** sensor (memuat offset).
- `dust_idle_ugm3` = nilai diam **harian**: median debu mentah saat `fan_duty_percent ≤ 30` sepanjang hari (`percentile_cont(0.5)`). `dust_rise_max_ugm3` = max(0, puncak debu mentah − `dust_idle_ugm3`). Ini berbeda dari dashboard, yang memakai jendela 10 menit per sampel. Keduanya dihitung hanya dari log mentah: hari yang sudah diringkas per jam bernilai `null`, dan hari yang sebagian sudah diringkas hanya memakai bagian yang masih mentah.

---

### `GET /api/overview` — status terkini semua alat

Dipakai halaman Ringkasan Lab. Satu request mengembalikan log terakhir setiap device aktif, dalam satu query yang memakai index `(device_id, recorded_at)`.

**`200 OK`**

```json
{
  "data": [
    {
      "id": "uuid-perangkat",
      "device_name": "Epen Meja 3",
      "location": "Lab DTETI",
      "latest": {
        "id": "10482",
        "tvoc_raw_ppb": 640,
        "tvoc_kalman_ppb": 512.8,
        "tvoc_baseline_ppb": 88,
        "temperature_celsius": 28.1,
        "humidity_percent": 60.2,
        "dust_outlet_ugm3": 31.4,
        "dust_idle_ugm3": 6.8,
        "dust_rise_ugm3": 24.6,
        "air_status": "BERBAHAYA",
        "fan_duty_percent": 100,
        "fan_rpm": 3290,
        "recorded_at": "2026-10-18T03:12:45.000Z"
      }
    }
  ],
  "server_time": "2026-10-18T03:12:47.120Z"
}
```

- `latest` bernilai `null` kalau device belum pernah mengirim data.
- `dust_idle_ugm3` dan `dust_rise_ugm3` dihitung per alat dari jendela 10 menit sebelum `latest` (satu query kecil per alat, paralel). Lihat [Debu outlet: nilai mentah dan kenaikan](#debu-outlet-nilai-mentah-dan-kenaikan).
- Status OFFLINE ditentukan di frontend: `server_time − latest.recorded_at > offline_after_ms`.

---

### `GET /api/devices` — daftar perangkat aktif

**`200 OK`**

```json
{
  "data": [
    {
      "id": "uuid-perangkat",
      "device_name": "Epen #1",
      "location": "Lab DTETI",
      "is_active": true,
      "inlet_distance_cm": 5,
      "filter_installed_at": "2026-10-01T02:00:00.000Z",
      "last_seen_at": "2026-10-16T03:12:45.000Z",
      "filter_runtime_hours": 37.4
    }
  ]
}
```

| Field | Keterangan |
|---|---|
| `inlet_distance_cm` | Jarak inlet yang direkomendasikan dari titik solder (default 5) |
| `filter_installed_at` | Waktu filter terakhir dipasang. `null` kalau belum dicatat. |
| `last_seen_at` | `recorded_at` dari log terakhir. `null` kalau belum ada data. |
| `filter_runtime_hours` | Perkiraan jam operasi filter: jumlah sampel dengan `fan_duty_percent > 0` sejak `filter_installed_at` (dari log mentah ditambah ringkasan per jam), dikali 5 detik, dibagi 3600. Nilainya `null` kalau `filter_installed_at` kosong. |

---

### `POST /api/devices/:id/filter` — catat penggantian filter

Endpoint ini dipanggil dari tombol **Filter diganti…** di panel Info Perangkat. Endpoint mengisi `filter_installed_at`, sehingga `filter_runtime_hours` dihitung ulang dari waktu tersebut.

**Body (opsional)**

```json
{ "installed_at": "2026-10-17T08:00:00+07:00" }
```

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `installed_at` | string (ISO 8601) | | Waktu filter dipasang. Kalau kosong, server memakai waktu sekarang. Tidak boleh di masa depan (toleransi 1 menit). |

**`200 OK`**

```json
{
  "success": true,
  "data": {
    "id": "uuid-perangkat",
    "filter_installed_at": "2026-10-17T01:00:00.000Z",
    "filter_runtime_hours": 0
  }
}
```

| Kode | Kapan terjadi |
|---|---|
| `400` | `id` bukan UUID, body bukan JSON valid, atau `installed_at` bukan tanggal / di masa depan |
| `401` | Belum login atau sesi sudah berakhir |
| `403` | Akun masih memakai password sementara (`code: "must_change_password"`) |
| `404` | Device tidak ditemukan atau tidak aktif |
| `500` | Kesalahan server atau database |

> **Wajib login sebagai Pengelola Lab** (cookie `epen_session`). User yang mencatat disimpan di `filter_installed_by`, dan namanya muncul sebagai `filter_installed_by_name` di respons ini dan di `GET /api/devices`.

Setelah berhasil, cache [rekomendasi](#rekomendasi-tindakan) alat itu dihapus, jadi pemakaian filter langsung dihitung ulang dari waktu pemasangan baru.

---

### `GET /api/recommendations` — rekomendasi tindakan per alat

Terbuka tanpa login, sama seperti `/api/overview`. Aturan dan angka batasnya dijelaskan di [Rekomendasi tindakan](#rekomendasi-tindakan).

| Permintaan | Respons |
|---|---|
| `GET /api/recommendations?device_id=<uuid>` | Satu objek untuk alat itu (alat aktif maupun nonaktif) |
| `GET /api/recommendations` | `{ "data": [ … ] }` untuk semua alat aktif, urut seperti `/api/devices`, dihitung paralel |

**`200 OK`** (satu alat)

```json
{
  "device_id": "uuid-perangkat",
  "generated_at": "2026-12-27T13:37:30.115Z",
  "health": "tindakan",
  "filter": {
    "installed_at": "2026-12-15T13:32:33.007Z",
    "runtime_hours": 206.87,
    "life_hours": 200,
    "dust_accum_ugm3h": 2604.6,
    "dust_accum_max": 2500,
    "dust_accum_approx": true,
    "usage_percent": 104.2
  },
  "reference": {
    "status": "collecting",
    "source": "earliest_raw",
    "from": "2026-12-27T10:32:33.007Z",
    "to": "2026-12-30T10:32:33.007Z",
    "baseline_ppb": 243,
    "idle_dust_ugm3": 52.3
  },
  "recommendations": [
    {
      "code": "filter_replace",
      "category": "filter",
      "severity": "tinggi",
      "title": "Filter perlu diganti",
      "reason": "Kipas sudah menyala 206,9 jam (batas 200 jam); akumulasi debu 2.605 dari 2.500 µg/m³·jam (perkiraan).",
      "actions": [
        "Ganti karbon aktif dan HEPA.",
        "Tekan \"Filter diganti…\" di Info Perangkat agar penghitung umur filter mulai dari nol.",
        "Tangani filter bekas sebagai limbah B3 laboratorium."
      ],
      "data": { "runtime_hours": 206.87, "life_hours": 200, "dust_accum_ugm3h": 2604.6, "dust_accum_max": 2500, "dust_accum_approx": true, "usage_percent": 104.2 }
    }
  ]
}
```

| Field | Keterangan |
|---|---|
| `generated_at` | Waktu hasil dihitung. Bisa sampai 60 detik lebih tua dari waktu permintaan karena cache. |
| `health` | `baik`, `perhatian`, atau `tindakan`, dari rekomendasi kategori filter dan perawatan saja. |
| `filter.runtime_hours` | Sama dengan `filter_runtime_hours` di `/api/devices`. `null` kalau `filter_installed_at` kosong. |
| `filter.dust_accum_ugm3h` | Akumulasi kenaikan debu outlet sejak filter dipasang (µg/m³·jam). `null` kalau level diam acuan belum ada. |
| `filter.dust_accum_approx` | `true` kalau sebagian akumulasi diperkirakan dari `sensor_hourly`. |
| `filter.usage_percent` | max(jam ÷ `life_hours`, akumulasi ÷ `dust_accum_max`) × 100, satu desimal. `null` kalau keduanya kosong. |
| `reference.status` | `ready` kalau sudah ada data setelah jendela kondisi awal berakhir, selain itu `collecting`. |
| `reference.source` | `after_filter_install` atau `earliest_raw`. `from`/`to` adalah rentang jendela (`null` kalau belum ada data). |
| `reference.baseline_ppb`, `reference.idle_dust_ugm3` | Median baseline TVOC dan median debu saat diam di jendela itu. `idle_dust_ugm3` bernilai `null` kalau sampel diam < 120. |
| `recommendations[]` | Urut tinggi → sedang → info. `category`: `filter`, `ruangan`, atau `perawatan`. `data` berisi angka yang dipakai aturan itu. |

| Kode | Kapan terjadi |
|---|---|
| `400` | `device_id` diisi tetapi bukan UUID |
| `404` | Device dengan `device_id` itu tidak ditemukan |
| `500` | Kesalahan server atau database |

---

### `GET /api/config` — konfigurasi tampilan (opsional)

Endpoint ini mengembalikan konfigurasi dari `lib/sensor.ts` supaya frontend tidak meng-hardcode ambang dan label.

```json
{
  "statuses": {
    "AMAN":      { "label": "Aman",      "headline": "Kualitas Udara Baik",    "emoji": "🟢", "color": "#22C55E", "text_light": "#15803D", "description": "..." },
    "WASPADA":   { "label": "Waspada",   "headline": "Asap Solder Terdeteksi", "emoji": "🟠", "color": "#F59E0B", "text_light": "#B45309", "description": "..." },
    "BERBAHAYA": { "label": "Berbahaya", "headline": "Kadar Asap Tinggi",      "emoji": "🔴", "color": "#EF4444", "text_light": "#DC2626", "description": "..." }
  },
  "tvoc_threshold_above_baseline_ppb": { "waspada": 207, "berbahaya": 359 },
  "sensor_warmup_sec": 45,
  "outlet_dust": { "window": 30 },
  "dust_rise": { "window_min": 10, "idle_duty_max": 30 },
  "recommendation": {
    "filter_life_hours": 200,
    "filter_dust_accum_max": 2500,
    "filter_warn_ratio": 0.9,
    "residue_window_min": 10,
    "residue_bad_share": 0.8,
    "residue_danger_share": 0.5,
    "residue_min_duty": 50,
    "ref_window_hours": 72,
    "drift_days": 3,
    "baseline_drift_ppb": 200,
    "idle_dust_drift_ugm3": 15,
    "idle_duty_max": 30
  },
  "poll_interval_ms": 5000,
  "offline_after_ms": 15000
}
```

`color` dipakai untuk aksen (ikon, garis, badge di tema gelap). `text_light` dipakai untuk teks di latar terang, termasuk email, supaya kontrasnya cukup.

`outlet_dust.window`: jumlah data terakhir yang dipakai untuk rata-rata dan puncak kenaikan debu outlet di dashboard detail.

`dust_rise`: panjang jendela nilai diam (menit) dan batas duty kipas (%) yang dianggap diam, dari `DUST_RISE` di `lib/dust-core.ts`. Dipakai frontend untuk teks keterangan; perhitungannya tetap di server.

`tvoc_threshold_above_baseline_ppb` dipakai untuk garis referensi grafik: garis digambar di `tvoc_baseline_ppb` + nilai ini, per alat. Kalau baseline belum ada (pemanasan), garis tidak digambar. Nilainya harus sama dengan fungsi keanggotaan fuzzy di firmware. Setiap kali firmware berubah, samakan `TVOC_THRESHOLD_ABOVE_BASELINE_PPB` di `lib/sensor.ts` dengan `EPEN_FZ_X_A` dan `EPEN_FZ_X_C` di `epen_config.h`. Status yang tampil tetap berasal dari `air_status` yang dikirim ESP32.

`sensor_warmup_sec` dipakai untuk teks "Pemanasan sensor".

`recommendation`: batas dan ambang [rekomendasi tindakan](#rekomendasi-tindakan) dari konstanta `RECOMMENDATION` di `lib/recommendations-core.ts`. Dipakai untuk keterangan batang pemakaian filter, catatan "72 jam pertama" di dashboard, dan semua angka di halaman Panduan. Jumlah sampel minimum dan lama cache tidak dikirim karena tidak ditampilkan. Rekomendasinya sendiri tetap dihitung di server.
