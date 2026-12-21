# Penyimpanan pendaftaran privat (belum aktif)

Jangan gunakan dataset CMS publik atau aset CDN Sanity untuk NIK, e-KTP, dan dokumen peserta. Dataset privat membutuhkan paket Sanity yang mendukung fitur tersebut secara permanen; trial dapat kembali menjadi publik. Jangan mengubah visibilitas dataset CMS produksi.

## Infrastruktur yang harus dikonfirmasi

- Dataset khusus `pendaftaran` dengan ACL `private` pada proyek Sanity yang berlangganan fitur privat; verifikasi tidak ada akses tanpa token. Pisahkan peran admin pendaftaran dari editor konten umum.
- R2 bucket khusus `sertifikat-pendaftaran` dengan public development URL dan custom domain publik dinonaktifkan. Berikan kredensial S3 object read/write hanya untuk bucket ini; jangan gunakan token akun global. Gunakan objek dengan key acak yang tidak memuat NIK/nama peserta.
- Turnstile untuk form publik, validasi token server-side, pembatasan percobaan dan kuota unggahan.
- Tetapkan masa retensi data dan penghapusan dokumen; siapkan kebijakan privasi yang dapat dibaca peserta.
- Tentukan apakah semua BR-01–BR-08 wajib di luar program POP. Asumsi sementara: hanya POP.

## Konfigurasi Vercel yang direncanakan

Nama variabel publik: `NEXT_PUBLIC_SANITY_REGISTRATION_DATASET` (nama dataset khusus saja), `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (site key publik). Semua rahasia hanya pada environment server Vercel: `SANITY_REGISTRATION_WRITE_TOKEN`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `TURNSTILE_SECRET_KEY`. Jangan kirim secret ke chat atau commit repo. Nama-nama ini rancangan untuk backend yang akan dibuat; belum mengaktifkan pengiriman.

## Status kode

Skema dokumen pendaftaran, studio terpisah /studio-pendaftaran, validasi input server-side dan batas 4 MiB per dokumen disiapkan. Validasi magic bytes bukan antivirus; berkas harus diperlakukan sebagai data tidak tepercaya. Studio belum menerima data; form tetap nonaktif. Backend upload, sesi, finalisasi, akses file admin, penghapusan upload gagal, rate limit dan test integrasi belum diterapkan. Jangan merge atau aktifkan pengiriman sebelum seluruhnya selesai.

## Kriteria aktivasi

1. Verifikasi akses anonim dataset menghasilkan tidak ada data, akses R2 anonim ditolak, dan kredensial memiliki scope minimum.
2. Uji alur dengan data sintetis — semua dokumen terhubung ke satu pendaftaran; retry tidak menghasilkan pendaftaran ganda; tidak ada secret/PII di log, URL, analytics atau client bundle.
3. Uji file tidak valid, ukuran berlebih, dokumen hilang, session expiry, spam, replay, kegagalan R2/Sanity, cleanup, dan akses admin yang tidak berwenang.
4. Baru setelah lulus, aktifkan form di produksi.
