# Praktisi Izin Hukum V14 • Instalasi baru

Paket ini untuk instalasi baru dengan SQLite dan satu container. Tidak ada database, transaksi, akun bawaan, berkas pelanggan, portofolio atau daftar harga. Pada instalasi pertama sistem membuat satu owner dari konfigurasi dan pengaturan dasar. Nama merek, logo, teks situs, FAQ serta alur kerja tetap tersedia. Periksa isi situs sebelum mempromosikannya.

**Domain** https://izinhukum.com · **Login owner** https://izinhukum.com/login?portal=tim

Isi OWNER_PASSWORD hanya di Coolify. BRAND_ADDRESS boleh kosong.

## 1. Upload manual ke GitHub

1. Ekstrak ZIP. Gunakan repositori baru **Private**. Hindari mengunggah ZIP V11/V12 karena memuat data lama.
2. Pilih **Add file → Upload files**. Tarik seluruh isi hasil ekstraksi sekaligus, termasuk folder **public** dan **server**. Jangan mengunggah ZIP atau folder pembungkusnya. Commit ke cabang utama.
3. Periksa halaman utama repositori. Harus langsung terlihat **Dockerfile**, **package.json**, **package-lock.json**, **public**, **server**, dan **README.md**. Pastikan subfolder seperti public/brand ikut terkirim. Berkas bertitik .gitignore, .dockerignore dan .env.example berisi aturan dan templat saja. Jika browser melewatkannya, bisa dibuat via Add file → Create new file. Dockerfile hanya menyalin kode dan aset yang dibutuhkan.
4. Jangan unggah .env asli, nilai rahasia, file data, backups, storage atau node_modules. Pada upload manual, periksa sendiri daftar file sebelum commit.

## 2. Buat aplikasi Coolify

1. Arahkan DNS domain ke server Coolify dan pastikan HTTPS dapat diaktifkan.
2. Di project dan environment tujuan pilih **New Resource → Application**. Untuk repositori privat hubungkan GitHub App dengan izin hanya ke repositori ini. Pilih repositori dan cabang yang tadi diisi.
3. Gunakan pengaturan berikut. Tidak perlu layanan database terpisah, perintah build tambahan atau port mapping ke host.

| Pengaturan | Nilai |
|---|---|
| Build Pack | Dockerfile |
| Base Directory | / |
| Dockerfile Location | /Dockerfile |
| Ports Exposes | 3000 |
| Domains | https://izinhukum.com |
| Health check | GET /healthz pada port 3000, status 200 |
| Replicas | 1 |

**Sebelum Deploy**, buka Persistent Storage dan tambahkan **Volume** baru. Gunakan nama pih-production dan Destination Path **/persist**. Biarkan source path kosong untuk named volume. Gunakan volume baru yang kosong. Jangan sambungkan volume V12.

Satu volume menyimpan database di /persist/data, unggahan di /persist/storage dan cadangan di /persist/backups. Jangan mount /app. Aplikasi berjalan sebagai user node (UID 1000). Jika memakai bind mount, pastikan folder tersebut bisa ditulis UID 1000. Jangan gunakan izin 777. Jangan gunakan beberapa replika atau dua deployment aktif bersamaan pada database ini. Gunakan pembaruan stop/start jika perlu.

## 3. Environment Variables

Isi variabel berikut di Coolify sebagai **runtime**. Matikan **Build Variable** untuk rahasia. Jangan menyimpan kata sandi di GitHub, Dockerfile atau log. Gunakan mode literal bila nilainya mengandung karakter khusus.

```dotenv
OWNER_EMAIL=admin@izinhukum.com
OWNER_PASSWORD=
OWNER_NAME=Pemilik
BRAND_PHONE=6289670177249
PUBLIC_URL=https://izinhukum.com
BRAND_EMAIL=admin@izinhukum.com
BRAND_ADDRESS=
REGISTRATION_ENABLED=true
MAX_UPLOAD_MB=15
```

- OWNER_EMAIL adalah email login pemilik. OWNER_PASSWORD harus unik, minimal 16 karakter dan maksimal 72 byte. Gunakan pengelola kata sandi, misalnya 32 karakter acak alfanumerik.
- BRAND_PHONE wajib berisi nomor WhatsApp usaha, diawali 62, tanpa tanda plus, nol lokal atau spasi. PUBLIC_URL diisi URL HTTPS yang sama dengan Domains tanpa garis miring akhir.
- OWNER_NAME, BRAND_EMAIL dan BRAND_ADDRESS dapat disesuaikan. Data profil usaha dibaca saat instalasi pertama. Perubahan berikutnya melalui Pengaturan.
- REGISTRATION_ENABLED=false menutup penerimaan permohonan baru. MAX_UPLOAD_MB menentukan batas unggahan utama.
- Dockerfile sudah mengatur NODE_ENV=production, HOST=0.0.0.0, PORT=3000, SESSION_COOKIE_SECURE=true, DATA_DIR=/persist/data, STORAGE_DIR=/persist/storage, BACKUP_DIR=/persist/backups. Biarkan nilai ini tetap berlaku.

## 4. Jalankan dan periksa

1. Simpan lalu klik **Deploy**. Build menginstal dependensi Node.js 24 lalu menguji aplikasi dengan database sementara yang dihapus setelah tes. Build memerlukan akses ke Docker Hub dan registry npm. Lihat Build Logs bila gagal.
2. Buka /healthz melalui HTTPS. Pastikan nilai ok adalah true. Masuk lewat **/login?portal=tim** dengan akun owner. Periksa Pengguna, Layanan dan Pesanan.
3. Buka **Profil & keamanan**. Ubah kata sandi awal, simpan di pengelola kata sandi dan uji login baru. Hapus OWNER_PASSWORD dari Coolify lalu deploy ulang dengan volume yang sama. Owner lama tidak dibuat ulang. Jika aplikasi meminta kredensial awal lagi, periksa volume sebelum memasukkan kata sandi baru. Mengedit ENV tidak mengganti password akun yang ada.
4. Lengkapi Pengaturan dan tinjau kebijakan transaksi. Di **Layanan & Harga → Tambah layanan** isi kode unik, kategori, nama dan harga positif dalam rupiah bulat. Harga mitra ≤ minimum ≤ publik. Tombol Terbitkan langsung mengaktifkan layanan. Alur awal terdiri dari lima tahap tanpa persyaratan tambahan. Tinjau biaya, durasi, persyaratan dan alur sebelum menerima pesanan. Siapkan akun tim di Pengguna.
5. Tinjau teks situs, kontak, privasi, ketentuan, serta integrasi secara terpisah. Pengiriman email, WhatsApp otomatis dan pembayaran langsung tidak diaktifkan oleh instalasi ini.

## 5. Pendaftaran dan persetujuan

- Klien membuka **/daftar**. Mitra membuka **/daftar?role=mitra**. Halaman login juga menyediakan tautan pendaftaran.
- Owner membuka **Pengguna → Permohonan akun**. Periksa nama, kepemilikan email dan nomor WhatsApp langsung dengan pemohon, lalu Setujui atau Tolak. Aplikasi tidak melakukan verifikasi OTP atau mengirim pemberitahuan persetujuan otomatis. Hubungi pemohon secara manual.
- Sebelum disetujui, pemohon tidak dapat login. Persetujuan membuat profil baru dan akun terkait. Mitra mulai sebagai reseller Silver tanpa plafon kredit. Penolakan menghapus permohonan. Keputusan masuk audit.
- Email yang sudah memiliki akun, profil atau permohonan tidak membuat duplikat. Respons publik sengaja sama. Untuk profil lama, verifikasi identitas lalu buat akses dari Pengguna dan tautkan ke profil yang benar. Batas pendaftaran 5 percobaan valid per IP per 15 menit per proses.

## 6. Cadangan dan pemulihan

Di Terminal container jalankan **npm run backup** ketika tidak ada unggahan atau perubahan dokumen. Cadangan di /persist/backups berisi snapshot SQLite, kunci integrasi jika ada, storage dan SHA256.json. Tunggu pesan berhasil. Salin ke media privat terenkripsi di luar server. Cadangan lokal ikut hilang bila volume dihapus. Simpan konfigurasi Coolify secara terpisah. Pantau kapasitas disk dan jadwalkan cadangan rutin.

Untuk memulihkan, hentikan aplikasi dan cadangkan kondisi terkini. Pulihkan folder data dan storage dari satu cadangan lengkap ke volume kosong. Jangan gabungkan file WAL lama. Periksa hak tulis UID 1000 dan uji login serta akses dokumen di lingkungan terpisah. Jangan menghapus volume lama sebelum hasilnya terverifikasi.

## 7. Jika ada kendala

| Gejala | Periksa |
|---|---|
| Dockerfile tidak ditemukan | Pindahkan isi folder pembungkus ke root repositori |
| 502 atau health check gagal | Port 3000, log runtime, variabel wajib dan izin tulis volume |
| Login kembali ke halaman masuk | Pastikan URL HTTPS dan domain benar, cookie diizinkan |
| Data tampak kosong setelah deploy | Hentikan input dan cek nama volume serta tujuan /persist |
| Pendaftar tidak muncul | Periksa email duplikat, status pendaftaran dan peran owner |
| npm ci gagal | Pastikan kedua file package ikut terunggah dan registry npm bisa diakses |

Dokumentasi resmi [Dockerfile](https://coolify.io/docs/applications/builds/dockerfile) · [Volume](https://coolify.io/docs/applications/configuration/persistent-storage) · [Variabel](https://coolify.io/docs/applications/configuration/environment-variables).
