# Padang Security Monitoring

Dashboard monitoring hasil Google Web dan Google Images untuk `padang.go.id`, dibuat dengan Astro, JavaScript murni, Tailwind CSS, Neon Postgres, dan Vercel.

## Fitur

- Login admin dengan password bcrypt, access JWT 15 menit, dan refresh JWT 7 hari dalam HttpOnly cookies.
- Scraping web dan gambar melalui SerpApi dari server.
- Setiap scraping membuat snapshot baru, termasuk beberapa snapshot pada tanggal yang sama.
- Vercel Cron menjalankan scraping setiap hari pukul 07.00 WIB (00:00 UTC).
- Filter snapshot berdasarkan tanggal/rentang tanggal, ringkasan statistik, hapus satu snapshot, dan halaman laporan cetak siap print (Cetak / Simpan PDF dari browser).
- SQL mentah berparameter melalui Neon serverless driver.

## Persiapan lokal

Memerlukan Node.js 20.19 atau lebih baru dan project Neon.

```sh
npm install
```

Salin `.env.example` menjadi `.env`, lalu isi:

- `DATABASE_URL`: connection string Neon (gunakan pooled connection string).
- `SERPAPI_KEY`: API key SerpApi.
- `JWT_SECRET`: secret acak minimal 32 karakter.
- `CRON_SECRET`: secret acak terpisah, dipakai untuk melindungi route cron.
- `ADMIN_EMAIL` dan `ADMIN_PASSWORD`: akun awal admin.

Siapkan tabel database, lalu buat admin:

```sh
npm run db:setup
npm run admin:create
npm run dev
```

Buka `http://localhost:4321/login`.

Jika database sudah memiliki akun admin, script `admin:create` tidak mengubah password yang tersimpan; ubah atau buat admin baru melalui SQL Neon.

## Deploy ke Vercel

1. Import folder ini sebagai project Vercel.
2. Set semua environment variables dari `.env.example` di Vercel, termasuk `CRON_SECRET`.
3. Deploy. Konfigurasi `vercel.json` menjalankan **lima cron job**, satu per keyword, mulai 00:00 UTC (07:00 WIB) dengan jeda 2 menit. Semua menulis ke satu snapshot harian.
4. Pastikan project Neon dapat diakses dari deployment dan jalankan `npm run db:setup` sekali dari lokal dengan `DATABASE_URL` production.
5. Jalankan `npm run admin:create` dengan kredensial admin yang aman untuk membuat akun awal.

### Catatan plan Vercel

- Setiap cron memproses **satu keyword** (web + gambar) sehingga berada di bawah batas durasi 60 detik plan Hobby.
- **Hobby** hanya mengizinkan jadwal cron harian dan eksekusi bisa tertunda dari jam yang diminta; menit mulai 00:00 UTC tetap dipakai. Untuk ketepatan 07:00 WIB, gunakan Pro.
- `CRON_SECRET` wajib diisi: route cron menolak request tanpa `Authorization: Bearer <CRON_SECRET>`, dan Vercel otomatis mengirim header itu bila env tersebut ada.

## API

- `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`
- `GET /api/reports?from=YYYY-MM-DD&to=YYYY-MM-DD`
- `DELETE /api/reports/:id` — menghapus satu snapshot dan semua record terkait.
- `DELETE /api/results/web/:id` dan `DELETE /api/results/images/:id` — menghapus satu hasil (bukan temuan).
- `POST /api/scrape` — manual, hanya untuk admin yang login. Body opsional `{ "keywords": ["slot"] }` untuk sebagian keyword.
- `GET /api/cron/scrape/:keyword` — dipanggil Vercel Cron dengan `Authorization: Bearer <CRON_SECRET>`; satu keyword per panggilan.
- `GET /api/cron/scrape` — versi lama (semua keyword sekaligus), butuh `maxDuration` 300 detik.

Jalankan `npm run build` untuk memeriksa tipe Astro dan membuat build produksi.
