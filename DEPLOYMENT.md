# Deployment V16 di GitHub dan Coolify

## Upgrade V14 atau V15

1. Catat commit, image, variabel, domain, UID, lokasi volume aktif, jumlah pengguna, pesanan, invoice dan dokumen. Pastikan volume yang hendak dipakai benar-benar berisi data/izinhukum.db. Jangan lanjut jika path berbeda dari konfigurasi server.
2. Hentikan aktivitas tulis dan unggahan. Jalankan npm run backup pada container lama. Simpan satu salinan lengkap di luar VPS, termasuk SHA256.json, storage dan data/integrations.key bila ada. Pastikan file pribadi tidak masuk GitHub.
3. Gunakan branch baru dari versi dasar yang cocok dengan nama patch. Ekstrak Patch ke root dan timpa berkas bernama sama. Jika ada perubahan lokal, tinjau diff terlebih dahulu. Alternatifnya pakai isi Full langsung sebagai root. Keduanya memuat Dockerfile, .dockerignore, .gitignore, .env.example, .github, public, server, templates dan dokumentasi. Jangan commit ZIP, .env, node_modules, database, storage atau cadangan.
4. Uji pada salinan volume terisolasi. Blokir pengiriman keluar dari staging apabila salinan masih memuat konfigurasi asli. Jalankan npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund dan npm test. Workflow GitHub juga mencoba docker build. Gunakan kredensial staging untuk pengujian integrasi.
5. Di aplikasi Coolify yang sama, pertahankan mount lama pada /persist dan direktori internal lama. Untuk konfigurasi bawaan, gunakan Dockerfile di root, port 3000, satu replika, domain HTTPS, health check /healthz. Volume harus dapat ditulis UID 1000. Hindari dua container aktif yang menulis SQLite yang sama. Jangan mount /app.
6. Pertahankan environment yang diperlukan. Kosongkan RESTORE_FROM saat upgrade biasa. PUBLIC_URL harus URL HTTPS kanonis tanpa garis miring akhir. Pertahankan SESSION_COOKIE_SECURE=true. Hapus OWNER_PASSWORD dari konfigurasi setelah instalasi awal dan penggantian kata sandi. Tanpa kredensial bootstrap, salah mount pada database kosong akan gagal startup.
7. Deploy commit V16. Startup menjalankan initialize V14 lalu server/migrations/015.sql dan server/migrations/016.sql secara transaksional dan dapat diulang. Jangan mengimpor SQL secara manual. SQL menambah tabel, indeks dan trigger baru. Pesanan lama tidak mendapat komisi retroaktif.
8. Periksa /healthz, login owner, /pusat, /sitemap.xml, halaman layanan, katalog dan unduhan dokumen lama. Bandingkan jumlah data dengan langkah pertama. Periksa satu pembayaran uji, satu notifikasi dan satu backup sebelum membuka trafik. Bila volume salah atau data tidak cocok, hentikan aplikasi dan ikuti ROLLBACK.md.

## Instalasi baru

Gunakan volume persisten baru pada /persist. Atur OWNER_EMAIL, OWNER_PASSWORD unik minimal 16 karakter dan maksimum 72 byte, BRAND_PHONE diawali 62, PUBLIC_URL serta identitas perusahaan di Coolify. Jangan menaruh rahasia dalam build arguments. Konfigurasi bawaan Docker menggunakan DATA_DIR=/persist/data, STORAGE_DIR=/persist/storage dan BACKUP_DIR=/persist/backups. Setelah login ganti kata sandi, lepaskan kata sandi bootstrap, lalu uji restart sebelum memasukkan data.

## Pemeriksaan V16

Gunakan patch dari versi yang tepat. Tidak ada kewajiban deploy V15 di antara V14 dan V16. Perubahan server/migrations/015.sql dan 016.sql dijalankan pada startup. File .github/workflows/test.yml memerlukan akses workflow GitHub. Validasi paket dengan npm ci sesuai Dockerfile. Bila ingin memeriksa tanpa mengirim pesan, gunakan salinan staging terisolasi dan blokir trafik ke penyedia nyata. Setelah redeploy lakukan hard refresh untuk menghindari cache aset lama. Pastikan proxy melewatkan webhook Doit dan koneksi SSE /api/live16. Jangan hapus volume saat membangun ulang image.
