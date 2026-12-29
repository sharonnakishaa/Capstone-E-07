# Checklist Uji Manual — Dashboard EPEN

Dokumen ini berisi matriks uji fungsional untuk dashboard monitoring Epen (bahan laporan C-501). Setiap baris berisi komponen yang diuji, langkah pengujian, hasil yang diharapkan, dan kolom hasil yang diisi penguji.

Karena hardware belum tersambung, data perangkat berasal dari simulator ESP32 (`scripts/simulate.ts`). Simulator mengirim payload yang sama dengan kontrak API firmware.

## Informasi pengujian

| | |
|---|---|
| Tanggal uji | |
| Penguji | |
| Versi (commit) | |
| Browser / perangkat | |
| URL | `http://localhost:3000` |

**Keterangan kolom Hasil:** ✅ Lulus · ❌ Gagal (jelaskan di kolom Catatan) · ➖ Tidak diuji

## Prasyarat

1. `.env` sudah terisi (`DATABASE_URL`, `DIRECT_URL`, `API_KEY`, SMTP). Untuk uji email tanpa mengirim email sungguhan, kosongkan `ALERT_EMAIL_TO=`. Server akan mencatat `[email] ALERT_EMAIL_TO not set — skipping` setiap kali alert lolos.
2. Skema database sudah sinkron: `npx prisma db push`.
3. Data awal tersedia: `npm run db:seed`.
4. Server berjalan di terminal 1: `npm run dev`.
5. Simulator berjalan di terminal 2 sesuai skenario pada tiap uji: `npm run simulate -- --scenario=<normal|spike|offline>`.
6. Akun Pengelola Lab untuk uji yang butuh login (E-07–E-09, G-03–G-07, M): `npm run user:add -- --email=<email> --name="<nama>"`. Simpan password yang ditampilkan.

---

## A. Status koneksi dan banner

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| A-01 | Indikator koneksi | Jalankan simulator `normal`, lalu buka dashboard. | Pill di topbar menampilkan titik hijau berdenyut dan teks **TERHUBUNG**. | | |
| A-02 | Banner status AMAN | Tunggu sampai status di terminal simulator `AMAN`. | Banner hijau bertuliskan **AMAN — Kualitas Udara Baik** dengan ikon centang. | | |
| A-03 | Banner status WASPADA | Tunggu sampai status di terminal simulator `WASPADA`. | Banner kuning bertuliskan **WASPADA — Asap Solder Terdeteksi** dengan ikon segitiga. | | |
| A-04 | Banner status BERBAHAYA | Jalankan simulator `spike` sampai status `BERBAHAYA`. | Banner merah bertuliskan **BERBAHAYA — Kadar Asap Tinggi**. | | |
| A-05 | Status mengikuti ESP32 | Bandingkan status di banner dengan kolom status di terminal simulator pada waktu yang sama. | Status di banner sama dengan `air_status` yang dikirim simulator. Server tidak menghitung status sendiri. | | |
| A-06 | Deteksi OFFLINE | Hentikan simulator (`Ctrl+C`) dan tunggu ±20 detik. | Pill berubah jadi **OFFLINE** merah. Banner abu-abu bertuliskan **OFFLINE — Tidak ada data dari perangkat** dan menyebut umur data terakhir. | | |
| A-07 | Pulih dari OFFLINE | Jalankan lagi simulator. | Dalam ≤ 5 detik setelah data pertama masuk, pill kembali **TERHUBUNG** dan banner kembali sesuai status. | | |
| A-08 | Skenario offline berkala | Jalankan simulator `offline` selama ±3 menit. | Status berganti TERHUBUNG ↔ OFFLINE mengikuti pola kirim 60 detik / diam 30 detik. | | |
| A-09 | Waktu data terakhir | Perhatikan "Data terakhir" di kanan banner. | Jam (WIB) sama dengan baris terakhir di terminal simulator dan berubah tiap 5 detik. | | |
| A-10 | Server tidak dapat dihubungi | Hentikan `npm run dev` sementara dashboard terbuka. | Pill menampilkan **ERROR** dan banner bertuliskan "Server tidak dapat dihubungi". Dashboard pulih sendiri setelah server dinyalakan lagi. | | |
| A-11 | Pemanasan sensor | Hentikan simulator, tunggu sampai OFFLINE, lalu jalankan lagi `npm run simulate`. Amati 45 detik pertama. | Banner bertuliskan **"AMAN — Pemanasan Sensor"** dengan penjelasan ±45 detik dan kipas belum aktif. Kartu TVOC menulis "Pemanasan sensor · nilai mentah", Baseline TVOC "— pemanasan", garis ambang tidak digambar (legend: "Ambang menunggu baseline"). Setelah ±45 detik, semuanya kembali normal dan garis ambang muncul. | | |

## B. Kartu metrik

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| B-01 | Kartu TVOC | Bandingkan kartu TVOC dengan baris terbaru di terminal simulator. | Angka besar = TVOC **Kalman** (dibulatkan). Teks kecil "Mentah: … ppb" = TVOC mentah. | | |
| B-02 | Bar dan ambang TVOC | Perhatikan bar TVOC dan nilai "Baseline TVOC" di Statistik Sesi. | Ada dua penanda ambang di **baseline + 207** dan **baseline + 359** ppb. Teks bawah: "Ambang: <baseline+207> / <baseline+359> ppb". Warna bar mengikuti status (hijau, kuning, atau merah). | | |
| B-03 | Kartu Kenaikan Debu Outlet | Bandingkan dengan baris terbaru di halaman log (kolom Debu Mentah dan Kenaikan). | Angka besar = kenaikan (sama dengan kolom Kenaikan). Teks kecil: "Nilai diam ±… · mentah … µg/m³", dengan nilai mentah = kolom Debu Mentah. Teks bawah: "Rata-rata … · puncak …" (kenaikan 30 data terakhir). Kursor di atas kartu menampilkan "Perkiraan dari data 10 menit terakhir; angka OLED bisa berbeda beberapa µg/m³." Pada ±30 detik pertama setelah alat lama mati, angka besar = nilai mentah dengan teks "Mentah · nilai diam belum cukup data". Tidak ada teks atau penanda batas filter. | | |
| B-04 | Kartu Suhu | Bandingkan dengan data terbaru di halaman log. | Nilai °C sesuai (1 desimal). | | |
| B-05 | Kartu Kelembapan | Bandingkan dengan data terbaru di halaman log. | Nilai % sesuai (1 desimal). | | |
| B-06 | Indikator tren | Amati badge persentase di tiap kartu selama beberapa pembaruan. | Badge menunjukkan perubahan terhadap data sebelumnya. Kenaikan TVOC dan debu ditandai merah. | | |
| B-07 | Pembaruan otomatis | Amati kartu tanpa memuat ulang halaman. | Nilai berubah tiap ±5 detik. | | |

## C. Grafik tren TVOC

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| C-01 | Dua garis | Amati grafik. | Ada garis tebal (TVOC Kalman) dan garis tipis pudar (TVOC mentah). Garis Kalman lebih halus daripada garis mentah. | | |
| C-02 | Legend | Amati legend di atas grafik. | Ada 4 item: TVOC Kalman, TVOC mentah, Waspada (<baseline+207> ppb), Berbahaya (<baseline+359> ppb). | | |
| C-03 | Garis ambang | Amati garis putus-putus. | Garis kuning di baseline + 207 ppb dan garis merah di baseline + 359 ppb, sesuai sumbu Y. Saat TVOC Kalman melewati garis merah, status di banner BERBAHAYA (selisih ±1 data karena pembulatan). | | |
| C-04 | Jumlah data | Amati sumbu X. | Grafik berisi 30 data terakhir (±2,5 menit), dan titik terbaru berada di ujung kanan. | | |
| C-05 | Tooltip | Arahkan kursor (atau sentuh, di ponsel) ke beberapa titik grafik. | Garis bantu vertikal dan tooltip muncul berisi jam (WIB), nilai Kalman, nilai mentah, dan status. Tooltip hilang saat kursor keluar dari grafik. | | |
| C-06 | Skala otomatis | Jalankan simulator `spike` (TVOC > 1.000 ppb). | Sumbu Y menyesuaikan nilai tertinggi, dan garis tidak terpotong. | | |

## D. Statistik sesi

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| D-01 | TVOC tertinggi, terendah, dan rata-rata | Bandingkan dengan 30 data terakhir di halaman log (kolom TVOC Kalman). | Nilai maksimum, minimum, dan rata-rata sesuai (dibulatkan). | | |
| D-02 | Baseline TVOC | Bandingkan dengan nilai `base` di terminal simulator. | Nilai baseline (ppb) sama. Selama pemanasan tampil "— pemanasan". | | |
| D-03 | Duty cycle kipas | Bandingkan dengan `fan_duty_percent` terbaru. | Nilai dalam persen 0–100 (25 / 60 / 85 / 100), bukan 0–255. | | |
| D-04 | Putaran kipas | Bandingkan dengan nilai `rpm` di terminal simulator. | Nilai RPM sesuai. | | |

## E. Info perangkat

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| E-01 | Jarak inlet | Amati panel Info Perangkat. | Menampilkan **5 cm** (nilai `inlet_distance_cm` device). Panduan juga menyebut ±5 cm. | | |
| E-02 | Jam operasi filter | Bandingkan dengan `filter_runtime_hours` di `GET /api/devices`. | Nilai jam sesuai, disertai tanggal pemasangan filter (WIB). | | |
| E-03 | Data terakhir | Amati item "Data Terakhir". | Menampilkan umur data (misalnya "3 detik lalu") dan tanggal-jam WIB. | | |
| E-04 | Panduan penggunaan | Baca panduan, lalu klik **Panduan lengkap →**. | Ada 3 poin: posisi alat di samping titik solder, inlet menghadap sumber asap, dan susunan filter karbon aktif → kipas → HEPA. Tautan membuka `/panduan.html`. | | |
| E-05 | Kenaikan debu rata-rata | Jalankan simulator `normal` selama ≥ 3 menit. | Item "Kenaikan Debu Rata-rata" menampilkan rata-rata kenaikan 30 data terakhir dengan keterangan "30 data terakhir. Perkiraan dari data 10 menit terakhir; …", sama dengan angka "Rata-rata" di kartu debu. | | |
| E-06 | Tanpa batas debu sesaat | Jalankan simulator `spike` selama ≥ 3 menit pada alat dengan filter baru. | Walaupun debu tinggi, kartu debu dan Info Perangkat tidak menampilkan warna peringatan atau teks "periksa filter". Batang **Pemakaian filter** tetap rendah, karena kondisi filter dinilai dari jam operasi dan akumulasi debu, bukan dari debu sesaat (lihat bagian Q). | | |
| E-07 | Catat penggantian filter | Masuk sebagai Pengelola Lab. Klik **Filter diganti…**, biarkan waktu default (sekarang), lalu klik **Simpan**. | Form tertutup dan muncul pesan hijau "Penggantian filter tercatat". Jam operasi filter kembali ke ±0 jam, dan tanggal pemasangan berubah ke waktu sekarang dengan keterangan "dicatat oleh <nama>". Nilainya tetap sama setelah halaman dimuat ulang. | | |
| E-08 | Catat penggantian mundur | Klik **Filter diganti…**, isi waktu 1 jam yang lalu, lalu klik **Simpan**. | Jam operasi filter menjadi ±1 jam (kalau simulator berjalan selama satu jam itu). | | |
| E-09 | Validasi waktu filter | Klik **Filter diganti…**, ubah waktu ke besok (ketik manual kalau pemilih tanggal membatasi), lalu klik **Simpan**. | Muncul pesan merah "installed_at tidak boleh di masa depan", dan data tidak berubah. Tombol **Batal** menutup form tanpa menyimpan. | | |

## F. Tabel log di dashboard

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| F-01 | Kolom tabel | Amati header tabel. | Kolomnya: #, Waktu, TVOC Kalman, TVOC Mentah, Suhu, RH, Kenaikan Debu (nilai mentah dan nilai diam muncul saat kursor diarahkan ke angka), **Status Fuzzy**, Kipas (duty %, tanpa label level). Tidak ada teks "AI" maupun "eCO₂". | | |
| F-02 | Isi tabel | Bandingkan 5 baris dengan halaman log. | 5 record terbaru, urut dari yang terbaru, dengan badge status berwarna. | | |
| F-03 | Tautan ke log | Klik "Lihat Semua Data →". | Halaman log terbuka. | | |
| F-04 | Ganti perangkat | Kalau ada > 1 device, ganti pilihan di dropdown topbar. | Semua kartu, grafik, statistik, info perangkat, dan tabel berganti ke data device terpilih. | | |

## G. Halaman log dan ekspor Excel

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| G-01 | Kolom halaman log | Buka `/logs.html`. | Kolomnya: waktu, TVOC mentah, TVOC Kalman, baseline, suhu, RH, debu mentah, kenaikan (nilai diam muncul saat kursor diarahkan ke angka), status fuzzy (badge), duty %, RPM. Tidak ada kolom level. | | |
| G-02 | Pagination | Klik halaman 2, halaman terakhir, lalu tombol ‹ dan ›. | 50 baris per halaman. Info "Menampilkan X–Y dari Z" sesuai, dan tombol nonaktif di halaman pertama dan terakhir. | | |
| G-03 | Default semua data | Buka `/logs.html?device=<id>` tanpa `from`/`to`. | Kedua input tanggal kosong, subjudul "Total N record · semua data", dan total sama dengan jumlah semua log alat itu. | | |
| G-04 | Filter rentang | Isi "Dari" = kemarin dan "Sampai" = hari ini, lalu klik **Tampilkan**. | Tabel kembali ke halaman 1 dan hanya berisi data dua hari itu (cek baris pertama dan terakhir di halaman terakhir). Subjudul memuat rentang berwarna terakota, dan URL berubah menjadi `…&from=YYYY-MM-DD&to=YYYY-MM-DD`. | | |
| G-05 | Salah satu tanggal kosong | Isi hanya "Dari" = hari ini, klik Tampilkan. Lalu kosongkan "Dari", isi hanya "Sampai" = kemarin, klik Tampilkan. | Pertama: "sejak <tanggal>", hanya data hari ini. Kedua: "sampai <tanggal>", tidak ada data hari ini. | | |
| G-06 | Rentang terbalik | Isi "Dari" = hari ini dan "Sampai" = kemarin, lalu klik Tampilkan. | Muncul pesan merah "Tanggal "Dari" tidak boleh setelah tanggal "Sampai"", dan tabel tidak berubah. Input tanggal tidak bisa memilih hari setelah hari ini. | | |
| G-07 | Rentang tanpa data | Pilih rentang sebelum data seed ada. | Tabel menampilkan "Tidak ada data pada rentang ini", pagination hilang, dan tombol Ekspor nonaktif. | | |
| G-08 | Rentang tersimpan di URL | Dengan filter aktif: muat ulang halaman, lalu ganti perangkat di dropdown. | Setelah muat ulang, input dan tabel tetap pada rentang yang sama. Setelah ganti perangkat, rentang tetap dipakai untuk alat baru. URL `?from=abc` atau `from` > `to` diabaikan (kembali ke semua data). | | |
| G-09 | Tombol Semua data | Dengan filter aktif, klik **Semua data**. | Input dikosongkan, URL tanpa `from`/`to`, dan total kembali seperti G-03. | | |
| G-10 | Ekspor mengikuti filter | Masuk sebagai Pengelola Lab. Pasang rentang seperti G-04, lalu klik **Ekspor Excel (.xlsx)**. | Keterangan ekspor menyebut rentang dan jumlah baris yang sama dengan subjudul tabel. File `epen-meja-1-<dari>-<sampai>.xlsx` terunduh, dan pesan "N baris diekspor" dengan N = total di tabel. Tanpa filter, nama file berakhiran `-all-all.xlsx`. | | |
| G-11 | Isi dan tampilan Excel | Buka file di Microsoft Excel. | Sheet bernama sesuai alat. Baris judul tebal, teks putih, latar biru tua, dan tetap terlihat saat di-scroll (freeze). Border hanya di area tabel: sel kosong di dalam tabel tetap berborder, sedangkan sel di bawah baris terakhir dan di kanan kolom RPM tanpa border. Kolom Waktu (WIB) berupa tanggal (bisa difilter per tanggal), dan kolom angka bisa langsung dijumlah dengan `=SUM()`. Data urut dari waktu terlama. Ada 13 kolom; setelah "Debu Outlet Mentah (µg/m³)" ada "Nilai Diam Debu (µg/m³)" dan "Kenaikan Debu (µg/m³)" (format `0.0`), terisi kecuali beberapa baris pertama setelah alat lama mati. | | |
| G-12 | Batas 50.000 baris | Pilih rentang (atau semua data) yang berisi > 50.000 data (± 69 jam data terus-menerus). | Keterangan ekspor memberi tahu rentang melebihi 50.000 baris dan meminta mempersempit, tombol Ekspor nonaktif. Tabel tetap bisa dibuka per halaman. | | |
| G-13 | Tanpa login | Keluar, lalu buka halaman log. | Filter rentang tetap bisa dipakai. Kotak ekspor diganti keterangan "hanya untuk Pengelola Lab" dengan tautan Masuk yang kembali ke halaman ini (termasuk rentangnya). | | |
| G-14 | Kalender pemilih tanggal | Klik bagian tengah kotak "Dari" (bukan ikonnya), pilih tanggal. Lalu buka kalender "Sampai". Ulangi di tema gelap. | Kalender langsung muncul saat kotak diklik. Di kalender "Sampai", tanggal sebelum "Dari" dan setelah hari ini tidak bisa dipilih. Di tema gelap, ikon dan kalendernya ikut gelap dan tetap terbaca. Mengetik tanggal dengan keyboard tetap bisa. | | |
| G-15 | Hapus data — akses | Tanpa login, lihat halaman log. Lalu masuk sebagai Pengelola Lab. | Tanpa login tidak ada tombol **Hapus data…**. Setelah masuk, tombol merah muda "Hapus data…" ada di kotak "Ekspor atau hapus data". `DELETE /api/admin/devices/<id>/logs` tanpa login → `401`. | | |
| G-16 | Pratinjau | Pakai alat seed. Pasang rentang satu hari yang berisi data, lalu klik **Hapus data…**. | Modal menampilkan jumlah baris log (sama dengan total di tabel), waktu data pertama–terakhir, nama alat, dan rentang. Tombol **Hapus permanen** nonaktif. Rentang tanpa data → "Tidak ada yang perlu dihapus" tanpa kolom konfirmasi. | | |
| G-17 | Ekspor dulu | Di modal, klik **Ekspor Excel dulu**. | File Excel rentang itu terunduh, dan pesan "N baris diekspor" tampil di dalam modal. Modal tetap terbuka. | | |
| G-18 | Konfirmasi nama | Ketik nama alat yang salah (atau beda huruf besar/kecil), lalu yang benar. Coba juga Batal, Esc, dan klik di luar modal. | Tombol Hapus permanen baru aktif saat nama persis sama. Batal/Esc/klik di luar tidak menghapus apa pun. `DELETE` dengan `confirm_name` salah lewat curl → `400`. | | |
| G-19 | Hapus berhasil | Dengan nama benar, klik **Hapus permanen** (atau tekan Enter). | Modal tertutup, pesan hijau "N baris log … dihapus", tabel menampilkan "Tidak ada data pada rentang ini". Data di luar rentang tetap ada (klik **Semua data**). Grafik tren untuk hari itu kosong. Riwayat aktivitas di Kelola Akun mencatat pelaku, alat, rentang, dan jumlah baris. | | |
| G-20 | Hapus semua data alat | Klik **Semua data**, lalu **Hapus data…** pada alat dummy. | Modal menyebut "SELURUH data alat ini", termasuk ringkasan per jam kalau ada. Setelah dihapus, alat tetap ada di Kelola Alat dan Ringkasan Lab menampilkannya tanpa data. | | |
| G-21 | Tampilan 375 px | DevTools → iPhone SE, tema gelap, filter aktif. | Kedua input tanggal berdampingan, tombol Tampilkan dan Semua data selebar penuh, dan tidak ada scroll horizontal di luar tabel. | | |

## H. Notifikasi email

Jalankan `npm run db:seed` sebelum H-01 supaya `last_alert_at` kembali kosong.

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| H-01 | Alert pertama | Jalankan simulator `spike`. | Saat status pertama kali WASPADA atau BERBAHAYA, log server mencatat satu alert (atau email masuk kalau `ALERT_EMAIL_TO` diisi). | | |
| H-02 | Cooldown 15 menit | Biarkan simulator `spike` berjalan ±5 menit. | Tidak ada alert tambahan walaupun status tetap WASPADA/BERBAHAYA. | | |
| H-03 | Eskalasi | Ulangi seed. Jalankan `normal` sampai alert pertama berstatus WASPADA, lalu ganti ke `spike`. | Satu alert tambahan terkirim saat status naik ke BERBAHAYA, walaupun masih dalam masa cooldown. | | |
| H-04 | Request bersamaan | Ulangi seed, lalu kirim 5 POST BERBAHAYA sekaligus (lihat perintah di bawah tabel). | Kelima request mendapat `201`, tapi alert hanya tercatat **satu kali**. | | |
| H-05 | Isi email | Isi `ALERT_EMAIL_TO` dengan email penguji, lalu ulangi H-01. | Subject `[EPEN <STATUS>] TVOC <n> ppb — Epen #1`. Isi email memuat TVOC Kalman dan mentah, baseline, status fuzzy, duty, RPM, "Debu outlet (nilai mentah sensor)", suhu, kelembapan, jarak inlet, dan tabel ambang yang dihitung dari baseline (baseline + 207 / + 359). Tidak ada teks eCO₂ maupun level fuzzy. | | |

Perintah untuk H-04 (PowerShell 7). Simpan payload BERBAHAYA dengan MAC alat hasil seed (`24:6F:28:00:00:01`) di `payload.json`:

```json
{"mac_address":"24:6F:28:00:00:01","tvoc_raw_ppb":620,"tvoc_kalman_ppb":540,"tvoc_baseline_ppb":90,"eco2_ppm":960,"temperature_celsius":28.4,"humidity_percent":60.2,"dust_outlet_ugm3":30.1,"air_status":"BERBAHAYA","fan_duty_percent":100,"fan_rpm":3290}
```

```powershell
1..5 | ForEach-Object -Parallel { curl.exe -s -X POST http://localhost:3000/api/sensor -H "Content-Type: application/json" -H "x-api-key: <API_KEY>" -d "@payload.json" }
```

## I. Validasi API

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| I-01 | Tanpa API key | POST `/api/sensor` tanpa header `x-api-key`. | `401 Unauthorized`. | | |
| I-02 | Body bukan JSON | POST dengan body teks biasa. | `400 Body bukan JSON valid`. | | |
| I-03 | Field tidak valid | POST dengan `humidity_percent: 120`, `fan_duty_percent: 255`, `air_status: "BAHAYA"`. | `400 Validasi gagal`, dan ketiga field disebutkan di `details`. | | |
| I-04 | MAC tidak terdaftar | POST dengan `mac_address: "24:6F:28:FF:FF:FF"`. | `404 MAC belum terdaftar atau alat tidak aktif` (bukan 500), dan log server mencatat MAC tersebut. | | |
| I-05 | Payload valid (MAC) | POST payload contoh dari README (`mac_address` alat hasil seed). | `201` dengan `{ success: true, id, air_status }`, dan data muncul di dashboard alat yang benar. | | |
| I-06 | Format MAC | POST dengan `mac_address: "246F28ABCDEF"`, lalu tanpa `mac_address` sama sekali (hanya `device_id` UUID hasil seed). | Keduanya `400`, dengan `details` untuk `mac_address`: "harus format MAC seperti 24:6F:28:AB:CD:EF" dan "wajib diisi". MAC huruf kecil (`24:6f:28:00:00:01`) tetap diterima `201`. | | |
| I-07 | Field tambahan | POST payload valid (`mac_address` alat hasil seed) ditambah `device_id` dan `fuzzy_level: "MED"`. | `201`. `device_id` dan `fuzzy_level` diabaikan tanpa error, dan data masuk ke alat milik MAC tersebut. | | |
| I-08 | Daftarkan alat | `npm run device:add -- --mac=24:6F:28:FF:FF:FF --name="Epen Uji"`, lalu ulangi I-04. | Script mencetak MAC dan device_id. POST yang tadinya `404` sekarang `201`, dan alat "Epen Uji" muncul di Ringkasan Lab. | | |
| I-09 | Suhu/RH kosong | POST payload valid dengan `temperature_celsius: null` dan `humidity_percent: null` (meniru SHT31 gagal baca). | `201`. Data tersimpan, kartu Suhu dan Kelembapan di dashboard menampilkan "—", dan nilai TVOC serta status tetap tampil normal. Payload dengan `temperature_celsius: "nan"` tetap ditolak `400`. | | |
| I-10 | `device:add` — validasi | Jalankan `npm run device:add` tanpa opsi, lalu `-- --mac=24:6F:28:FF:FF:FF --name=<61 karakter> --location=<61 karakter> --inlet=150`, lalu `--inlet=lima`. | Setiap perintah berhenti dengan exit code 1 dan pesan yang sama dengan API Kelola Alat: "--mac harus format MAC seperti 24:6F:28:AB:CD:EF", "--name maksimal 60 karakter", "--location maksimal 60 karakter", "--inlet harus angka > 0 dan ≤ 100 (cm)". Tidak ada alat yang tersimpan atau berubah. | | |

## J. Tampilan

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| J-01 | Tema gelap | Klik tombol tema di topbar. | Semua komponen berganti ke tema gelap, termasuk grafik, legend, banner, dan badge. Tooltip tombol berubah menjadi "Beralih ke mode terang". Pilihan tema tersimpan setelah halaman dimuat ulang, dan halaman tidak sempat berkedip terang saat dimuat. | | |
| J-02 | Tema di halaman lain | Setelah memilih tema gelap, buka `/logs.html`, `/trends.html`, `/devices.html`, `/accounts.html`, `/panduan.html`, dan `/login.html`. | Semua halaman memakai tema yang sama. Di Ringkasan Lab, dashboard, dan Tren, mengganti tema langsung menggambar ulang warna kartu/grafik. | | |
| J-03 | Tablet (≤ 1100 px) | Ubah lebar jendela ke ±1000 px. | Kartu metrik jadi 2 kolom, dan grafik serta statistik bertumpuk. | | |
| J-04 | Ponsel 375 px | DevTools → *device toolbar* → iPhone SE. | Kartu 1 kolom dan topbar terlipat. Tidak ada scroll horizontal di halaman; tabel bisa digeser di dalam kartunya sendiri. | | |
| J-05 | Halaman log 375 px | Ulangi J-04 di `/logs.html`. | Form ekspor tersusun rapi, tombol Ekspor selebar layar, dan tabel bisa digeser di dalam kartu. | | |
| J-06 | File bersama | Buka kedelapan halaman (`lab`, `index`, `logs`, `trends`, `devices`, `accounts`, `login`, `panduan`) dengan DevTools → Console dan Network terbuka. | `/epen.js` dimuat `200` di setiap halaman (dan `/auth.js` sesudahnya, kecuali di login). Console tidak menampilkan error seperti "Identifier … has already been declared" atau "… is not defined". | | |

## K. Retensi data

Uji ini memakai `--days=0` supaya data hasil seed langsung diproses. **Data mentah selain jam berjalan akan terhapus.** Jalankan hanya di database dummy, lalu `npm run db:seed` untuk memulihkan data.

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| K-01 | Dry-run | `npm run db:retention -- --dry-run --days=0` | Menampilkan batas waktu, jumlah log, dan jumlah ringkasan per jam. Jumlah baris di `sensor_logs` tidak berubah (cek di Prisma Studio). | | |
| K-02 | Ringkas dan hapus | Catat jam operasi filter di dashboard, lalu jalankan `npm run db:retention -- --days=0`. | Script melaporkan N ringkasan ditulis dan M log dihapus, dengan angka yang sama seperti K-01. Di Prisma Studio, `sensor_hourly` berisi N baris dan `sensor_logs` hanya berisi data jam berjalan. | | |
| K-03 | Jam operasi filter tetap | Muat ulang dashboard setelah K-02. | Jam operasi filter sama dengan sebelum K-02 (selisih ≤ 1 jam). | | |
| K-04 | Dijalankan ulang | Jalankan lagi `npm run db:retention -- --days=0` dalam jam yang sama. | Muncul "Tidak ada data yang melewati masa retensi", dan tidak ada ringkasan ganda. | | |
| K-05 | Cron: tanpa secret | `curl "https://capstone-e-07.vercel.app/api/cron/retention?dry_run=1"` (tanpa header). | `401 Unauthorized`. | | |
| K-06 | Cron: dry run | Ulangi dengan `-H "Authorization: Bearer <CRON_SECRET>"`. | `200` dengan `dry_run: true`, `cutoff` sekitar 60 hari lalu, dan `row_count`. Jumlah baris di database tidak berubah. | | |
| K-07 | Cron terjadwal | Buka *Vercel → Project → Settings → Cron Jobs* keesokan harinya. | Ada jadwal `/api/cron/retention` (`0 19 * * *`), dan eksekusi terakhir sukses. Log Vercel memuat baris `[cron/retention] …`. | | |

## L. Ringkasan Lab (banyak alat)

Prasyarat: `npm run db:seed -- --devices=4`, lalu `npm run simulate -- --all --scenario=normal,spike,offline,normal`.

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| L-01 | Halaman utama | Buka `http://localhost:3000/`. | Dialihkan ke `/lab.html`, dan tampil 4 kartu: Epen Meja 1 sampai 4. | | |
| L-02 | Isi kartu | Bandingkan satu kartu dengan baris terbaru di terminal simulator untuk alat yang sama. | Status, TVOC Kalman (besar), TVOC mentah, duty kipas, RPM, serta kenaikan debu outlet sesuai. Mengarahkan kursor ke baris Debu menampilkan nilai mentahnya. | | |
| L-03 | Urutan kartu | Amati urutan kartu selama beberapa menit. | Kartu BERBAHAYA selalu paling atas, diikuti WASPADA, OFFLINE, lalu AMAN. Status yang sama diurutkan menurut nama (Meja 2 sebelum Meja 10). | | |
| L-04 | Ringkasan atas | Hitung kartu per status. | Pill BERBAHAYA/WASPADA/AMAN/OFFLINE menunjukkan jumlah yang sama. Judul menyebut status terburuk, misalnya "1 dari 4 alat BERBAHAYA". | | |
| L-05 | Judul tab | Amati judul tab browser saat ada alat BERBAHAYA. | Judul tab diawali "(1 BERBAHAYA)". | | |
| L-06 | OFFLINE per alat | Tunggu fase offline alat dengan skenario `offline`. | Hanya kartu alat itu yang berubah jadi OFFLINE (pudar, "Data terakhir … lalu"). Kartu lain tidak terpengaruh. | | |
| L-07 | Tanpa chip filter | Tunggu ±3 menit pada alat dengan skenario `spike`. | Kartu alat itu **tidak** menampilkan chip "⚠ Periksa filter", tetapi nilai debu tetap tampil. | | |
| L-08 | Buka detail | Klik salah satu kartu. | Dashboard detail terbuka untuk alat yang diklik (nama di dropdown sesuai), dan URL berisi `?device=<id>`. | | |
| L-09 | Navigasi | Dari dashboard detail, buka "Lihat Semua Data", lalu kembali dengan "Dashboard", lalu "‹ Ringkasan Lab". | Halaman log dan dashboard tetap menampilkan alat yang sama, dan tombol terakhir kembali ke Ringkasan Lab. | | |
| L-10 | Banyak lokasi | Di Prisma Studio, ubah `location` salah satu device menjadi lokasi lain. | Kartu dikelompokkan per lokasi dengan judul grup dan jumlah alat. | | |
| L-11 | Tampilan 375 px | DevTools → iPhone SE. | Kartu tersusun satu kolom tanpa scroll horizontal. | | |
| L-12 | Pemanasan di kartu | Ulangi langkah A-11 sambil melihat Ringkasan Lab. | Kartu alat itu menulis "Pemanasan sensor" di bawah nilai TVOC selama ±45 detik pertama. | | |

## M. Login Pengelola Lab

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| M-01 | Akses tanpa login | Dalam keadaan belum masuk, buka Ringkasan Lab, dashboard detail, dan halaman log. | Ketiga halaman tampil normal. Di topbar ada tombol **Masuk**. | | |
| M-02 | Aksi terkunci | Masih tanpa login, lihat panel Info Perangkat dan bagian Ekspor Excel di halaman log. | Di Info Perangkat tertulis tautan "Masuk untuk catat filter" dalam satu baris (bukan tombol "Filter diganti…"). Di halaman log tertulis "Ekspor Excel hanya untuk Pengelola Lab", dan form ekspor tidak tampil. | | |
| M-03 | Password salah | Klik **Masuk**, isi email benar dan password salah. | Muncul pesan merah "Email atau password salah", kolom password dikosongkan, dan pengguna tetap di halaman login. | | |
| M-04 | Email tidak terdaftar | Isi email yang tidak terdaftar. | Pesan yang sama persis dengan M-03, tanpa memberi tahu apakah emailnya terdaftar. | | |
| M-05 | Login berhasil | Dari halaman log, klik **Masuk**, lalu isi email dan password yang benar. | Kembali ke halaman log yang sama (device yang sama). Nama pengguna dan tombol **Keluar** tampil di topbar, dan form Ekspor Excel muncul. | | |
| M-06 | Sesi bertahan | Pindah ke Ringkasan Lab dan dashboard detail, lalu tutup dan buka lagi browser. | Tetap dalam keadaan masuk di semua halaman. Tombol "Filter diganti…" tersedia. | | |
| M-07 | Logout | Klik **Keluar**. | Halaman dimuat ulang dalam keadaan belum masuk, dan aksi kembali terkunci seperti M-02. | | |
| M-08 | API terlindungi | Tanpa login, jalankan `curl "http://localhost:3000/api/sensor?format=xlsx&device_id=<uuid>"`. | `401 {"error":"Silakan masuk terlebih dahulu"}`. Hal yang sama berlaku untuk `POST /api/devices/<uuid>/filter`. | | |
| M-09 | Cabut akses | Masuk dengan akun A di browser 1. Di browser 2, masuk dengan akun B dan nonaktifkan akun A di Kelola Akun. Di browser 1, coba catat penggantian filter. | Ditolak dengan pesan "Silakan masuk terlebih dahulu". Widget kembali menampilkan **Masuk** setelah halaman dimuat ulang. | | |
| M-10 | Peringatan sisa percobaan | Dari satu browser, masukkan password salah 7 kali berturut-turut untuk email yang sama. | Mulai percobaan ke-7, pesan error menyebut "Sisa N percobaan sebelum dikunci 15 menit". | | |
| M-11 | Terkunci | Lanjutkan sampai percobaan gagal ke-10, lalu coba sekali lagi (bahkan dengan password **benar**). | Respons `429`: "Terlalu banyak percobaan masuk yang gagal. Coba lagi dalam … menit". Tombol Masuk nonaktif dengan hitung mundur, dan password benar pun ditolak selama terkunci. Setelah hitung mundur habis, login dengan password benar berhasil. | | |
| M-12 | Peringatan tidak aktif | Untuk uji cepat, ubah sementara `SESSION_IDLE_SEC` di `lib/auth.ts` menjadi `3 * 60`, jalankan ulang dev server, lalu masuk dan buka dashboard tanpa menyentuh mouse/keyboard. | Setelah ±2 menit muncul kotak di bawah layar: "Tidak ada aktivitas. Sesi pengelola … berakhir dalam 60 detik" dengan hitung mundur. Klik **Tetap masuk** → kotak hilang dan sesi berlanjut. (Kembalikan nilai `30 * 60` setelah uji M-12 s/d M-14.) | | |
| M-13 | Keluar otomatis | Ulangi M-12, kali ini biarkan hitung mundur habis. | Halaman dimuat ulang dalam keadaan belum masuk (tombol **Masuk**), dan muncul keterangan "Sesi pengelola berakhir otomatis setelah 3 menit tidak aktif" selama ±8 detik. Halaman publik tetap tampil normal. | | |
| M-14 | Aktivitas di tab lain | Masuk, buka dashboard di tab 1 dan Kelola Alat di tab 2. Biarkan tab 1 diam, tapi klik/scroll di tab 2 setiap menit selama 4 menit. | Tab 1 tidak menampilkan peringatan dan tidak keluar, karena aktivitas di tab 2 ikut dihitung. Di DevTools → Network, `/api/auth/me` terkirim paling sering sekali per menit. | | |
| M-15 | Reset setelah berhasil | Salah 3 kali, lalu masuk dengan password benar. Keluar, lalu salah 1 kali lagi. | Login berhasil. Setelah itu, pesan salah tidak menyebut sisa percobaan, karena catatan gagal untuk email itu sudah direset. | | |
## N. Kelola Alat

Prasyarat: masuk sebagai Pengelola Lab. Untuk N-02 sampai N-04, kirim data dari MAC yang belum terdaftar, misalnya simulator `npm run simulate` setelah alat seed dinonaktifkan (N-06), atau POST `mac_address: "24:6F:28:FF:FF:01"`.

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| N-01 | Akses | Tanpa login, buka `/devices.html`. Lalu masuk dan lihat topbar di halaman lain. | Tanpa login tampil pesan "Khusus Pengelola Lab" dan tombol Masuk. Setelah login, tautan **Kelola Alat** (ikon roda gigi) muncul di topbar Ringkasan Lab, dashboard, dan halaman log. | | |
| N-02 | Alat baru terdeteksi | Kirim data dari MAC yang belum terdaftar, lalu tunggu ≤ 10 detik di halaman Kelola Alat. | MAC muncul di panel **Alat baru terdeteksi** dengan titik hijau "Sedang mengirim data" dan jumlah kiriman yang bertambah. | | |
| N-03 | Daftarkan dari deteksi | Klik **Daftarkan**, isi nama "Epen Uji", lalu klik **Daftarkan alat**. | MAC terisi otomatis. Muncul pesan hijau, MAC hilang dari panel deteksi, alat muncul di Daftar alat sebagai AKTIF, dan kiriman berikutnya `201` serta tampil di Ringkasan Lab. | | |
| N-04 | Abaikan | Untuk MAC lain di panel deteksi, klik **Abaikan**. | MAC hilang dari panel. Kalau alat itu masih mengirim, MAC-nya muncul lagi dalam ≤ 10 detik. | | |
| N-05 | Tambah manual & validasi | Tambah alat dengan MAC `246F28ABCDEF`, lalu dengan MAC alat yang sudah terdaftar. | Pesan merah: format MAC salah, lalu "MAC … sudah terdaftar sebagai …". Tidak ada alat ganda. | | |
| N-06 | Nonaktifkan | Klik **Nonaktifkan** pada alat seed. Di modal konfirmasi, coba dulu **Batal**, tombol Esc, dan klik di luar kotak (ketiganya tidak mengubah apa pun), lalu ulangi dan klik **Nonaktifkan**. | Status jadi NONAKTIF, alat hilang dari Ringkasan Lab, dan data yang dikirim ke MAC itu ditolak `404`. Klik **Aktifkan** pada alat yang sama: muncul modal "Aktifkan alat?" (tombol terakota biasa, bukan merah). Setelah dikonfirmasi, alat tampil lagi di Ringkasan Lab, dan data lamanya tetap ada di halaman log. | | |
| N-07 | Ubah | Klik **Ubah**, ganti nama dan jarak inlet, lalu simpan. | Form berpindah ke mode "Ubah alat" dengan tombol Batal. Setelah simpan, nama baru tampil di daftar dan di Ringkasan Lab, dan jarak inlet baru tampil di Info Perangkat. | | |
| N-08 | Hapus — syarat | Lihat baris alat aktif dan nonaktif. Lewat curl/DevTools, kirim `DELETE /api/admin/devices/<id alat aktif>` dengan `confirm_name` benar. | Tombol **Hapus** (merah) hanya ada di baris alat NONAKTIF. Request untuk alat aktif → `409` "Nonaktifkan alat terlebih dahulu". | | |
| N-09 | Hapus — pratinjau & konfirmasi | Klik **Hapus** pada alat dummy yang nonaktif. Ketik nama yang salah, lalu coba Batal, Esc, dan klik di luar modal. | Modal menampilkan nama, MAC, jumlah baris log beserta rentang waktunya, dan tautan ke halaman log untuk ekspor. Tombol Hapus permanen baru aktif saat nama persis sama. Batal/Esc/klik di luar tidak menghapus apa pun. | | |
| N-10 | Hapus — berhasil | Ketik nama yang benar, lalu klik **Hapus permanen** (atau Enter). | Pesan hijau "… dihapus permanen beserta N baris log". Alat hilang dari daftar, dari dropdown dashboard/log/tren, dan dari Ringkasan Lab. Riwayat aktivitas mencatat pelaku, nama, MAC, dan jumlah baris. Kalau MAC itu masih mengirim data, MAC-nya muncul di **Alat baru terdeteksi**. | | |
| N-11 | Tampilan 375 px | DevTools → iPhone SE, buka Kelola Alat dan Ringkasan Lab dalam keadaan login. | Topbar tetap satu baris (tombol Kelola Alat dan Keluar berupa ikon). Panel, form, dan tabel tersusun satu kolom, dan tabel bisa digeser di dalam kartunya. | | |

## O. Tren jangka panjang

Prasyarat: alat sudah mengirim data minimal beberapa hari (atau data seed). Buka `/trends.html` dari tautan **Lihat tren jangka panjang →** di dashboard detail.

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| O-01 | Navigasi | Klik **Lihat tren jangka panjang →** di dashboard detail dan di halaman log. | Halaman Tren terbuka untuk alat yang sama. URL berisi `?device=<id>&days=30`, dan tombol **Dashboard** kembali ke alat yang sama. | | |
| O-02 | Rentang waktu | Klik **7 hari**, **30 hari**, lalu **90 hari**. | Tombol yang dipilih berwarna aksen. Jumlah hari di grafik dan teks "… s.d. …" berubah sesuai rentang, dan URL ikut berubah (`days=`). | | |
| O-03 | Hari tanpa data | Pilih rentang yang mencakup hari tanpa data. | Hari itu tetap tampil di sumbu tanggal. Batang kosong, dan garis TVOC/debu terputus (tidak dihubungkan melewati celah). | | |
| O-04 | Ringkasan | Bandingkan kotak ringkasan dengan grafik durasi status. | "Alat menyala" sama dengan jumlah semua batang. Jam Berbahaya dan Waspada sama dengan jumlah segmen merah dan kuning, dan "Terbanyak" menunjuk hari dengan segmen merah tertinggi. | | |
| O-05 | Tooltip | Arahkan kursor (atau sentuh) ke beberapa hari di ketiga grafik. | Kolom hari tersorot, dan tooltip menampilkan tanggal lengkap serta nilai hari itu (jam per status, rata-rata/puncak TVOC, serta puncak kenaikan, nilai diam harian, dan rata-rata/puncak debu mentah). | | |
| O-06 | Debu outlet | Lihat grafik debu outlet. | Judul "Puncak kenaikan debu outlet harian", legenda "Puncak kenaikan", tanpa garis putus-putus batas filter. Hari yang sudah diringkas per jam tidak punya titik (garis terputus). Kalau tidak ada satu hari pun yang punya nilai kenaikan, judul berubah menjadi "Debu outlet harian (mentah)" dengan legenda "Rata-rata mentah" dan keterangan offset ±50 µg/m³. Kalau GP2Y belum mengirim data, muncul pesan "Belum ada data debu outlet…". | | |
| O-07 | Melewati retensi | Setelah ada data > 60 hari (atau setelah uji K-02), pilih **90 hari**. | Hari-hari yang data mentahnya sudah diringkas tetap muncul dengan nilai yang wajar (tidak kosong). | | |
| O-08 | Tampilan 375 px | DevTools → iPhone SE, pilih 90 hari, tema gelap. | Kotak ringkasan dua kolom, grafik satu kolom, label tanggal terakhir tidak terpotong, dan tidak ada scroll horizontal. | | |

---

## P. Kelola Akun

Prasyarat: dua akun pengelola (A dan B), dua browser atau satu jendela biasa + satu jendela penyamaran. Masuk sebagai A.

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| P-01 | Akses | Tanpa login, buka `/accounts.html`. Lalu masuk, buka Kelola Alat, dan klik tab **Kelola Akun**. Klik juga nama di topbar dari halaman lain. | Tanpa login tampil "Khusus Pengelola Lab". Setelah login, tab Kelola Alat/Kelola Akun berpindah dengan garis terakota di tab aktif. Klik nama membuka Kelola Akun dan langsung fokus ke "Ganti password Anda". | | |
| P-02 | Daftar akun | Lihat tabel Daftar akun. | Semua akun tampil dengan status, login terakhir, dan tanggal dibuat. Baris A bertanda **ANDA** dan hanya punya aksi Ubah nama dan Ganti password. Tidak ada hash password di respons `GET /api/admin/users` (cek di DevTools → Network). | | |
| P-03 | Buat akun | Isi email `uji@ugm.ac.id` (coba dulu huruf besar `Uji@UGM.ac.id`) dan nama, lalu klik **Buat akun**. Klik **Salin**. | Modal menampilkan password acak 14 karakter dengan tombol Salin ("Tersalin ✓"). Akun muncul di tabel dengan email huruf kecil dan keterangan kuning "Password sementara". Membuat akun dengan email yang sama lagi → pesan merah "sudah punya akun". | | |
| P-04 | Login akun baru | Di browser 2, masuk dengan akun baru dan password dari P-03. | Login diterima, lalu kartu berganti ke **"Buat password baru"** (tanpa kolom password sementara). Coba password baru 9 karakter, ulangan berbeda, dan sama dengan password sementara → pesan merah. Isi password baru yang valid → diarahkan ke halaman tujuan dalam keadaan masuk. Di browser 1 (muat ulang), keterangan "Password sementara" hilang. | | |
| P-05 | Reset password | Di browser 1, klik **Reset password** pada akun baru dan konfirmasi. Di browser 2, muat ulang halaman. | Modal menampilkan password baru. Browser 2 langsung keluar (topbar menampilkan **Masuk**). Password lama ditolak. Masuk dengan password baru → kembali diminta membuat password baru seperti P-04. | | |
| P-06 | Nonaktifkan | Klik **Nonaktifkan** pada akun baru (coba dulu Batal/Esc). Lalu coba masuk dengan akun itu di browser 2. | Status NONAKTIF dan tombol Reset password hilang. Sesi akun itu berakhir. Login dengan password benar → pesan "Akun ini dinonaktifkan…"; dengan password salah → "Email atau password salah" (status akun tidak terbuka). | | |
| P-07 | Aktifkan lagi | Klik **Aktifkan** pada akun tadi. | Status AKTIF, dan akun bisa masuk lagi dengan password terakhirnya. | | |
| P-08 | Pengaman akun sendiri | Lewat DevTools/curl: `PATCH /api/admin/users/<id A>` dengan `{"is_active":false}` lalu `{"reset_password":true}` sambil masuk sebagai A. | Keduanya `400` ("Tidak bisa menonaktifkan akun sendiri", "Untuk akun sendiri, pakai Ganti password"). `{"email":"x@y.z"}` juga `400`. | | |
| P-09 | Ubah nama | Klik **Ubah nama** pada akun A, ganti nama, tekan **Enter**. | Nama di tabel dan di topbar langsung berubah. Batal/Esc tidak mengubah apa pun. | | |
| P-10 | Ganti password — validasi | Di "Ganti password Anda": isi password saat ini salah; lalu password baru 9 karakter; lalu ulangan yang tidak sama; lalu password baru = password lama. | Pesan merah sesuai tiap kasus. Password saat ini salah dijeda ±0,6 detik dan ikut dihitung rate limit login (lihat M-10). | | |
| P-11 | Ganti password — berhasil | Masuk sebagai A juga di browser 2. Di browser 1, ganti password dengan benar. Muat ulang kedua browser. | Pesan hijau. Browser 1 tetap masuk, browser 2 keluar. Login berikutnya hanya menerima password baru. Password manager browser menawarkan menyimpan password baru untuk email A. | | |
| P-12 | Script darurat | Nonaktifkan akun baru, lalu jalankan `npm run user:add -- --email=uji@ugm.ac.id`. | Terminal mencetak "Password akun … direset dan akun diaktifkan lagi". Akun aktif kembali dengan password baru dari terminal. | | |
| P-13 | Login gagal — daftar | Di jendela penyamaran, salah password 3× untuk email A dan 2× untuk email yang tidak terdaftar. Tunggu ≤ 15 detik di Kelola Akun (browser 1). | Kartu "Login gagal & blokir" menampilkan email A ("Akun <nama>", 3/20) dan email asing ("Bukan akun terdaftar", 2/20). Di Per IP ada IP itu dengan 5/10; kalau sama dengan IP browser 1, bertanda "IP Anda saat ini". | | |
| P-14 | Buka blokir IP | Lanjutkan salah password di jendela penyamaran sampai terkunci (M-11). Di browser 1, klik **Buka blokir** pada IP itu. | Sebelum dibuka: item IP berbingkai merah dengan "Terkunci sampai HH:MM WIB" dan tombol Buka blokir terakota. Setelah diklik: pesan hijau, item hilang, dan jendela penyamaran bisa langsung mencoba masuk lagi (hitung mundurnya tidak perlu ditunggu — muat ulang halaman login). Riwayat aktivitas mencatat siapa yang membuka. | | |
| P-15 | Reset hitungan email | Klik **Reset hitungan** pada email asing dari P-13. | Item hilang dari Per email. Item IP tidak terpengaruh. `DELETE /api/admin/login-failures` tanpa parameter → `400`. | | |
| P-16 | Riwayat — aksi akun | Lakukan P-03 (buat akun), P-05 (reset), P-06 (nonaktifkan), P-09 (ubah nama), P-11 (ganti password), dan P-14 (buka blokir). Lihat kartu **Riwayat aktivitas** tanpa memuat ulang halaman. | Setiap aksi muncul paling atas dengan waktu WIB, nama pelaku (email saat kursor diarahkan), dan kalimat yang benar, misalnya "Nama A **menonaktifkan akun** uji@ugm.ac.id" dengan kata kerja merah untuk nonaktif. Tidak ada password di riwayat. | | |
| P-17 | Riwayat — aksi alat & data | Daftarkan alat, ubah lokasinya, nonaktifkan, catat penggantian filter (di alat aktif), ekspor Excel satu hari lalu tanpa rentang (semua data) di halaman log, hapus data satu hari (G-19), hapus alat (N-10), dan abaikan satu MAC. Coba juga ekspor yang ditolak (rentang > 50.000 baris). Lalu klik **Muat ulang** di kartu riwayat. | Semua aksi tercatat dengan target nama alat atau MAC. "Mengubah alat" menyebut field yang berubah. Ekspor tampil sebagai "Nama **mengekspor data** N baris log <alat> ke Excel" dengan baris kecil "rentang: <tanggal>" atau "rentang: seluruh data", dan N sama dengan jumlah baris di file; ekspor yang ditolak tidak tercatat. Hapus data menyebut jumlah baris dan rentang tanggal. Hapus alat menyebut jumlah log ikut terhapus dan tetap terbaca walau alatnya sudah tidak ada. | | |
| P-18 | Riwayat — script & paginasi | Jalankan `npm run user:add -- --email=<akun uji>`. Kalau riwayat > 30 baris, klik **Muat lebih banyak**. | Muncul "Script user:add **mereset password** …". Muat lebih banyak menambah 30 baris berikutnya tanpa duplikat, dan tombolnya hilang saat riwayat habis. | | |
| P-19 | Password sementara — tidak bisa dilewati | Reset akun uji, lalu masuk di browser 2 tapi di langkah "Buat password baru" langsung buka `/devices.html`, `/logs.html`, dan `/accounts.html` lewat bilah alamat. Lewat DevTools di browser yang sama, kirim `GET /api/admin/users`. | Setiap halaman langsung kembali ke langkah "Buat password baru", kali ini **dengan** kolom "Password sementara" yang wajib diisi. API membalas `403` dengan `code: "must_change_password"`. Mengisi password sementara yang salah → pesan merah, dan dihitung sebagai login gagal (P-13). | | |
| P-20 | Password sementara — keluar dulu | Di langkah "Buat password baru", klik **Keluar, ganti nanti**. | Kembali ke Ringkasan Lab dalam keadaan belum masuk. Halaman pemantauan bisa dibuka normal. Login berikutnya dengan password sementara kembali ke langkah ganti password. | | |
| P-21 | Batas panjang dari server | Tanpa login, buka `/login.html` dengan DevTools → Network dan lihat respons `GET /api/auth/me`. Masuk, lalu di DevTools → Elements periksa input Email, Nama lengkap, Password baru/Ulangi di Kelola Akun, serta Nama alat/Lokasi di Kelola Alat. Reset akun uji, keluar, lalu di DevTools → Network → *Block request URL* blokir `/api/auth/me`, muat ulang login, masuk dengan password sementara, dan isi password baru 9 karakter, lalu 129 karakter (tempel). | Respons tanpa login hanya `{ user: null, idle_timeout_sec, password_min, password_max, email_max, text_max }`, tanpa data lain. Input mendapat `maxlength` 120 (email), 60 (nama/lokasi), dan 128 (password, ditambah `minlength` 10), sesuai respons itu; keterangan "Minimal 10 karakter." tampil. Saat `/api/auth/me` diblokir, keterangan kosong, input tanpa batas, dan Console tanpa error, tapi server tetap menolak dengan pesan merah "Password baru minimal 10 karakter" / "Password baru maksimal 128 karakter". | | |
| P-22 | `user:add` — validasi | Jalankan `npm run user:add` tanpa opsi, lalu `-- --email=<121 karakter>@ugm.ac.id --name=Uji`, `-- --email=bukan-email --name=Uji`, dan `-- --email=<email baru> --name=<61 karakter>`. | Setiap perintah berhenti dengan exit code 1 dan pesan yang sama dengan API Kelola Akun: "--email wajib diisi", "--email maksimal 120 karakter", "--email harus alamat email yang valid", "--name maksimal 60 karakter". Tidak ada akun yang dibuat atau direset, dan Riwayat aktivitas tidak bertambah. | | |
| P-23 | Tampilan 375 px | DevTools → iPhone SE, tema gelap. Buka Kelola Akun dan modal password. | Tab tidak terpotong, kartu bertumpuk satu kolom, tombol form selebar penuh, tabel bisa digeser di dalam kartunya, dan modal password muat di layar. | | |

---

## Q. Rekomendasi tindakan dan panduan

Fitur ini diperiksa dengan uji logika dan **data simulasi**, bukan dengan alat asli, karena rekomendasi filter dan perawatan butuh data ratusan jam atau beberapa hari. Lihat README → *Rekomendasi tindakan* dan *Data simulasi untuk rekomendasi*.

Prasyarat:
1. **Peringatan basis data:** `npm run db:seed:demo -- --yes` menulis 5 alat `[SIMULASI]` dan ribuan baris data ke basis data di `DATABASE_URL`. Sebaiknya pakai basis data pengembangan. Sebelum menjalankan, pastikan di Kelola Alat tidak ada alat asli ber-MAC `24:6F:28:00:01:…`, karena `--cleanup` menghapus semua alat dengan awalan itu.
2. `npm run dev` berjalan, lalu `npm run db:seed:demo -- --yes`. Catat `device_id` yang dicetak.
3. Untuk Q-08: `npm run simulate -- --device=<id Pencemar tersisa> --scenario=residue`, biarkan berjalan ≥ 10 menit. Simulator mengirim email peringatan sungguhan ke `ALERT_EMAIL_TO`; kosongkan variabel itu kalau tidak ingin ada email.
4. Setelah semua uji selesai: Q-17 (`--cleanup`).

| ID | Komponen | Langkah | Hasil yang diharapkan | Hasil | Catatan |
|---|---|---|---|---|---|
| Q-01 | Uji logika | `npx tsx scripts/check-recommendations.ts` | Semua baris `OK`, diakhiri "Semua uji lolos." dan exit code 0. | | |
| Q-02 | Pengaman seed | `npm run db:seed:demo` (tanpa `--yes`), lalu `npm run db:seed:demo -- --cleanup`. | Keduanya menampilkan host basis data dan peringatan, lalu berhenti dengan exit code 1. Tidak ada alat yang dibuat atau dihapus. | | |
| Q-03 | Seed demo | `npm run db:seed:demo -- --yes`, lalu buka Ringkasan Lab. | Lima alat berawalan `[SIMULASI]` tampil di grup "Data simulasi". Terminal mencetak `device_id`, rekomendasi yang diharapkan, dan perintah simulator. Riwayat aktivitas mencatat "mendaftarkan alat" untuk alat yang baru dibuat. | | |
| Q-04 | Filter perlu diganti | Buka dashboard detail `[SIMULASI] Filter perlu diganti`. | Bagian Rekomendasi: badge **Kondisi alat: Perlu tindakan** (merah) dan kartu merah "Tinggi · Filter — Filter perlu diganti" dengan alasan berisi jam (> 200) dan akumulasi debu "(perkiraan)". Catatan "Data kondisi awal alat masih dikumpulkan (72 jam pertama)…" tampil. Di Info Perangkat, batang Pemakaian filter > 100 % berwarna merah dengan keterangan "batas 200 jam · akumulasi debu …/2.500 µg/m³·jam (perkiraan)". | | |
| Q-05 | Siapkan filter pengganti | Buka `[SIMULASI] Siapkan filter pengganti`. | Badge **Perlu perhatian** (kuning) dan kartu kuning "Sedang · Filter — Siapkan filter pengganti". Batang pemakaian 90–99 % berwarna kuning. | | |
| Q-06 | Sensor bergeser | Buka `[SIMULASI] Sensor bergeser`. | Badge **Perlu perhatian** dan dua kartu kuning "Sedang · Perawatan sensor": baseline TVOC (acuan ±240 ppb dan tiga nilai harian ±480 ppb beserta tanggalnya) serta debu outlet saat diam (acuan ±52, sekarang ±70 µg/m³). Tidak ada catatan "kondisi awal masih dikumpulkan". | | |
| Q-07 | Normal | Buka `[SIMULASI] Normal`. | Badge **Kondisi alat: Baik** dan satu baris "Tidak ada tindakan yang perlu dilakukan saat ini." Batang pemakaian ±1 % hijau. | | |
| Q-08 | Pencemar tersisa | Dengan simulator `residue` berjalan ≥ 10 menit, buka `[SIMULASI] Pencemar tersisa` dan tunggu ≤ 60 detik. | Kartu merah "Tinggi · Ruangan — Asap belum turun walau kipas sudah bekerja" dengan alasan "Status belum kembali Aman selama 10 menit walaupun kipas rata-rata berputar …%" dan tindakan buka pintu/jendela, exhaust fan, posisi inlet ±5 cm, dan jeda menyolder. Badge kondisi alat tetap **Baik**. | | |
| Q-09 | Rekomendasi hilang | Hentikan simulator `residue`, tunggu ±20 detik sampai alat OFFLINE, lalu tunggu ≤ 60 detik. | Kartu "Asap belum turun" hilang, karena aturan ruangan hanya dinilai saat alat online. | | |
| Q-10 | Filter belum dicatat | Buka alat yang `filter_installed_at`-nya kosong (atau buat alat baru di Kelola Alat). | Kartu biru "Info · Filter — Waktu pemasangan filter belum dicatat". Badge kondisi alat **Baik**, dan batang pemakaian tidak tampil. | | |
| Q-11 | Catat filter diganti | Masuk sebagai Pengelola Lab. Di `[SIMULASI] Filter perlu diganti`, klik **Filter diganti…** lalu **Simpan**. | Tanpa menunggu 60 detik, kartu "Filter perlu diganti" hilang, badge menjadi **Baik**, dan batang pemakaian kembali ±0 %. | | |
| Q-12 | Ringkasan Lab | Buka Ringkasan Lab dan tunggu ≤ 60 detik. | Kartu alat simulasi menampilkan satu baris, misalnya "⚠ 1 rekomendasi · Perlu tindakan" (merah), "⚠ 2 rekomendasi · Perlu perhatian" (kuning), atau "✓ Kondisi alat baik". Di DevTools → Network, `/api/recommendations` dipanggil sekali per menit, sedangkan `/api/overview` tetap tiap 5 detik. | | |
| Q-13 | API | `curl http://localhost:3000/api/recommendations`, `…?device_id=<id>`, `…?device_id=bukan-uuid`, dan `…?device_id=<uuid acak>`. | Berturut-turut: `{ "data": [ … ] }` untuk semua alat aktif; satu objek; `400`; `404`. Permintaan kedua untuk alat yang sama dalam 60 detik menghasilkan `generated_at` yang sama (cache). Tanpa login tetap `200`. | | |
| Q-14 | Halaman Panduan | Klik tombol **Panduan** di topbar Ringkasan Lab, dashboard, log, tren, Kelola Alat, dan Kelola Akun, serta tautan "Panduan pengguna" di halaman login. | Semua membuka `/panduan.html`. Teks status sama dengan `statuses` di `/api/config`, dan semua angka batas (200 jam, 2.500, 90 %, 10 menit, 80 %, 50 %, 72 jam, 3 hari, 200 ppb, 15 µg/m³, 45 detik, baseline + 207 / + 359 ppb) sama dengan `/api/config`. | | |
| Q-15 | Keterangan satuan | Arahkan kursor ke ikon (i) di samping "ppb" dan "µg/m³" (dashboard) serta "ppb TVOC" (Ringkasan Lab). Ulangi dengan menyentuh ikon di mode ponsel DevTools. | Muncul satu kalimat arti satuan (ppb: bagian per miliar, 1.000 ppb = 1 ppm; µg/m³: mikrogram partikel per meter kubik). Menyentuh ikon di kartu Ringkasan Lab **tidak** membuka dashboard detail, dan keterangannya tetap terbuka walau kartu diperbarui tiap 5 detik. | | |
| Q-16 | Tampilan | Ulangi Q-04 dan Q-12 di lebar 375 px dan ±800 px, tema terang dan gelap. Buka juga `/panduan.html`. | Kartu rekomendasi satu kolom di ponsel, tidak ada scroll horizontal, warna merah/kuning/biru tetap terbaca di kedua tema. Di topbar ponsel, ikon Panduan berada di baris kedua di samping pemilih alat (dashboard, log, tren). | | |
| Q-17 | Bersihkan | `npm run db:seed:demo -- --cleanup --yes`. | Kelima alat simulasi hilang dari Ringkasan Lab dan Kelola Alat. Riwayat aktivitas mencatat "menghapus permanen alat … beserta N baris log" untuk tiap alat. Alat lain tidak berubah. | | |

---

## Ringkasan hasil

| Bagian | Jumlah uji | Lulus | Gagal | Tidak diuji |
|---|---|---|---|---|
| A. Status koneksi dan banner | 11 | | | |
| B. Kartu metrik | 7 | | | |
| C. Grafik tren TVOC | 6 | | | |
| D. Statistik sesi | 4 | | | |
| E. Info perangkat | 9 | | | |
| F. Tabel log di dashboard | 4 | | | |
| G. Halaman log, ekspor, dan hapus data | 21 | | | |
| H. Notifikasi email | 5 | | | |
| I. Validasi API | 10 | | | |
| J. Tampilan | 6 | | | |
| K. Retensi data | 7 | | | |
| L. Ringkasan Lab | 12 | | | |
| M. Login Pengelola Lab | 15 | | | |
| N. Kelola Alat | 11 | | | |
| O. Tren jangka panjang | 8 | | | |
| P. Kelola Akun | 23 | | | |
| Q. Rekomendasi tindakan dan panduan | 17 | | | |
| **Total** | **176** | | | |
