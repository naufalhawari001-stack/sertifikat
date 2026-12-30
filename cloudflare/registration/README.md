# Pendaftaran privat Cloudflare D1 + R2
Status awal: **tidak aktif**. Form website tetap menampilkan preview terkunci sampai deployment dan pengujian selesai.
Worker berdiri pada hostname pendaftaran.solusi-sertifikat.com agar kode analytics CMS tidak dapat membaca formulir. Sanity tidak menyimpan data peserta. Tidak ada URL R2 publik.

## Provisioning (akun Cloudflare resmi, paket Free)
1. Buat D1 `sertifikat-pendaftaran` dan R2 Standard `sertifikat-pendaftaran-private` (public dev URL OFF, tanpa custom domain). Periksa pemakaian R2 total akun dan kuota Workers/D1, termasuk proyek lain. Jangan upgrade paket atau aktifkan produk berbayar. R2 bisa menagih jika total akun melewati free tier; batas kode adalah per aplikasi, bukan jaminan akun.
2. Isi database_id nyata pada wrangler.toml, jalankan `npx wrangler d1 migrations apply sertifikat-pendaftaran --remote` dari folder ini. Pastikan binding DB dan FILES benar.
3. Buat widget Turnstile untuk hostname pendaftaran.solusi-sertifikat.com. Isi TURNSTILE_SITE_KEY, simpan TURNSTILE_SECRET_KEY memakai `npx wrangler secret put TURNSTILE_SECRET_KEY`. Tidak ada secret di GitHub.
4. Buat custom domain Worker yang telah diotorisasi pemilik domain, dan Cloudflare Access self-hosted application khusus `pendaftaran.solusi-sertifikat.com/admin*` dengan kebijakan Allow untuk email admin berwenang saja, tanpa bypass. Isi ACCESS_ISSUER (https://<team>.cloudflareaccess.com), ACCESS_AUD, ADMIN_EMAILS (comma separated). Worker memvalidasi JWT signature, aud, iss, exp, allowlist; workers.dev ditolak.
5. Deploy Worker masih tertutup. Uji akses anonim /admin, file, API, host, forged JWT, CSRF, Turnstile, D1 dan R2 privacy. Uji data sintetis saja. Uji kuota, upload salah, cleanup kegagalan, retry, dan tampilan mobile. Uji CPU Workers Free (10ms); cek apakah parsing multipart 20 MiB aman pada ukuran realistis. Jangan upgrade otomatis bila gagal: pecah upload atau turunkan batas.
6. Pertahankan manual_pause=1 sampai privacy notice, periode retensi peserta, dan operator admin disetujui. Pastikan BR-01–BR-08 hanya POP, dan persyaratan dokumen lain dikonfirmasi. Jangan hapus dokumen peserta secara otomatis tanpa kebijakan retensi.
7. Aktifkan REGISTRATION_ENABLED=true bila semua tes lulus, kemudian buka via dashboard. Set REGISTRATION_PUBLIC_URL=https://pendaftaran.solusi-sertifikat.com di Vercel, redeploy sekali, dan verifikasi.
8. Dashboard admin: https://pendaftaran.solusi-sertifikat.com/admin. Semua akses identitas/dokumen harus terautentikasi; unduhan attachment saja.

## Guard
Produksi: 3 GiB total reservasi R2 aplikasi, 120 pengajuan/hari (UTC), 200/bulan; fallback tanpa konfigurasi tetap 1 GiB dan 15/hari, 100 admin downloads/hari dan 3000/bulan. Total 20 MiB per peserta, 3 MiB per dokumen. D1 membuat reservasi sebelum upload; reservasi gagal hanya dilepas setelah penghapusan R2 berhasil. Cron membersihkan upload gagal/terbengkalai, tidak menghapus pendaftaran yang berhasil. Admin bisa menutup pendaftaran. Kuota per aplikasi tidak mencakup penggunaan proyek Cloudflare lain; pantau akun dan atur batas lebih rendah jika perlu. Validasi signature berkas bukan pemindaian malware; admin jangan membuka dokumen tidak tepercaya tanpa proteksi.

## Test lokal
`node --test cloudflare/registration/registration.test.mjs` dari root repo (Node 22.13+). SQL migration, biaya akun, akses yang sah, validasi Turnstile real, UI dan pengujian end-to-end harus diverifikasi di Cloudflare staging sebelum produksi.

## Pengaturan pendaftaran per program
Migrasi `0002_program_status.sql` wajib diterapkan pada D1 pendaftaran sebelum deployment Worker versi ini. Migrasi bersifat aditif dan idempoten: lima program mewarisi pengaturan master lama pada pemasangan pertama; perubahan operator tidak ditimpa. Di produksi gunakan D1 pendaftaran yang sama, bukan database CMS atau database baru.

Di dashboard CMS > Pendaftaran, Administrator dengan izin `registration.read` dan `registration.write` dapat membuka/menutup tiap program secara independen. Status efektif juga mengikuti konfigurasi keamanan dan kuota. Hanya Super Admin dapat mengubah jeda darurat global; jeda tersebut tidak mereset pilihan program. Perubahan dicatat pada `registration_audit`. Program baru tanpa baris konfigurasi tertutup secara default.

Halaman publik menampilkan status per program dari Worker pendaftaran melalui service binding. API pendaftaran memeriksa status program dan memeriksanya kembali secara atomik saat reservasi berkas D1. Pengajuan yang sudah mendapat reservasi sebelum perubahan status dapat diselesaikan. Kuota, penyimpanan privat, validasi berkas, dan OTP tidak berubah.
