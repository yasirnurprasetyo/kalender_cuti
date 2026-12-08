# Ruang Cuti

Aplikasi pengajuan cuti dengan Laravel, API berbasis session, React, FullCalendar, dan Bootstrap.

## Menjalankan aplikasi

Kebutuhan: PHP 8.3+, Composer, Node.js 18+, npm, dan MySQL 8+.

1. Pastikan database `kalender_cuti_it` sudah dibuat di MySQL.
2. Atur kredensial database di `.env` (nilai awal mengikuti konfigurasi lokal yang diminta).
3. Jalankan:

   ```bash
   composer install
   npm install
   php artisan migrate --seed
   ```

4. Di terminal pertama jalankan `npm run dev`, kemudian di terminal lain `php artisan serve`.
5. Buka `http://localhost:8000`.

Seeder menyediakan akun demo `manager@cuti.test` dan `employee@cuti.test`, keduanya berkata sandi `password`. Ganti atau hapus akun demo sebelum aplikasi digunakan di lingkungan nyata.

## Fitur dan aturan

- Karyawan dapat melihat kalender, membuat pengajuan, serta melihat riwayat miliknya.
- Manager dapat melihat seluruh pengajuan dan menyetujui atau menolak pengajuan yang masih menunggu.
- Tanggal dihitung sebagai hari kerja Senin–Jumat. Sabtu dan Minggu ditandai di kalender dan tidak mengurangi kuota.
- Kuota hanya dipotong saat manager menyetujui pengajuan untuk jenis cuti yang mengurangi kuota. Pengajuan pending ikut memesan kuota untuk mencegah pengajuan berlebih.
- Pengajuan aktif (pending/approved) dengan rentang yang tumpang tindih ditolak.
- Endpoint JSON memakai session Laravel, CSRF, dan middleware autentikasi.

## Endpoint

| Method | Endpoint | Akses |
| --- | --- | --- |
| `POST` | `/api/login` | Publik |
| `GET` | `/api/me` | Login |
| `POST` | `/api/logout` | Login |
| `GET` | `/api/leave-requests` | Login |
| `POST` | `/api/leave-requests` | Login |
| `PATCH` | `/api/leave-requests/{id}/review` | Manager |
