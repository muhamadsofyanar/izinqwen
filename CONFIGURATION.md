# Konfigurasi operasional

## Portal dan website

Masuk sebagai owner. Menu Website mengelola logo, media, Beranda, SEO, FAQ, artikel, testimoni, proyek, paket dan Wilayah. Untuk halaman per kota, buat Wilayah dengan judul, kota, provinsi, uraian dan kode layanan aktif. Terbitkan dan cek /info/ID serta /sitemap.xml. Halaman memakai ID agar tautan lama tetap berlaku. Untuk membuat beberapa halaman sekaligus, lihat ADMIN-V16.md.

Di Pusat layanan → Pengaturan, isi identitas, warna heksadesimal, teks banner, catatan footer, gambar Open Graph HTTPS dan navigasi. Tulis satu tautan per baris misalnya Layanan|#layanan atau Masuk|/login. Kosongkan untuk memakai navigasi semula. Teks beranda mengubah 84 teks statis yang terdeteksi pada templat saat rilis. Konten dinamis dan data dari CMS dapat mengganti teks ini. Tata letak dan skrip tetap dikendalikan kode.

Isi ID Google Analytics G-… atau angka Meta Pixel. Skrip baru dimuat setelah pengguna menekan tombol izin analitik pada halaman itu. Periksa peristiwa PageView di akun tujuan. PWA membutuhkan HTTPS dan browser yang mendukung pemasangan. Hanya halaman pemberitahuan offline disimpan. Data klien memerlukan koneksi.

## Akun, akses dan komunikasi

Pada menu Integrasi pemilik, siapkan Mailketing (token, nama, email pengirim tervalidasi), Starsender (token dan perangkat WhatsApp aktif), lalu gunakan tujuan uji yang Anda kuasai. Pantau status pengiriman. Pengaturan dienkripsi dengan kunci di DATA_DIR/integrations.key. Kunci harus ikut dipulihkan bersama database.

Di /pusat#account, minta kode ke email, pilih apakah ingin 2FA, lalu verifikasi. Kode 8 angka berlaku 5 menit dan maksimal 5 percobaan. Login 2FA dilakukan dua tahap. Masukkan email dan sandi dengan kode kosong, lalu masukkan kode dan kirim lagi. Sebelum mengaktifkan 2FA pemilik, pastikan email berfungsi dan tersedia jalur pemulihan operasional. Bila penyedia gagal, perbaiki layanan email terlebih dahulu. Jangan mengandalkan reset sandi sebagai cara menonaktifkan 2FA. Verifikasi email bersifat opsional agar akun lama tetap dapat digunakan. Pemulihan mandiri non-owner memakai kode sekali pakai 15 menit. Akun owner dikecualikan sesuai V14.

Akun menampilkan sesi dan riwayat masuk. Sistem menambahkan penolakan per grup API untuk karyawan di atas peran lama. Contoh orders, payments, documents. Grup berarti segmen pertama setelah /api/. readonly membatasi perubahan dengan pengecualian keamanan akun. Pembatasan satu grup tidak menyembunyikan ringkasan pada endpoint lain. Tetapkan peran dasar paling terbatas. Keranjang sampah memulihkan arsip klien, mitra, layanan, vendor, prospek, dokumen, pesanan, serta konten Website yang dihapus sejak V16 sebagai draf. Pemulihan tidak menciptakan kembali file yang hilang.

## Pesanan, formulir dan pembayaran

Editor formulir menyimpan isian wajib dengan beberapa tipe per layanan dan checklist untuk pesanan baru. Mengubah label checklist dapat membuat kunci baru. Klien mengirim formulir dari Pusat layanan. Pemilik dan pengirim dapat mengunduh PDF atau DOCX. QR pada PDF dan tautan DOCX memeriksa nomor, layanan dan waktu registrasi. Jangan menganggap QR sebagai tanda tangan digital atau bukti integritas semua isi. Formulir merupakan arsip pengajuan tersendiri. Buat pesanan melalui alur operasional, lalu cek progres di portal klien.

Kalkulator memakai harga publik. Selain voucher berkode V16, tersedia satu voucher global dengan batas tanggal UTC dan persen 0–100. Staff memasukkan kode pada pesanan langsung dengan harga publik tanpa modifikasi. Diskon dihitung per item dan dibatasi minimum. Harga penawaran khusus dan pesanan mitra tidak memakai voucher.

Masukkan tarif Silver, Gold dan Platinum pada Harga mitra. Harga per mitra mengalahkan tarif tingkat, lalu dipakai harga mitra bawaan atau publik. Bronze lama tetap tersedia. Tautan referral mitra mengisi atribusi klien baru ketika disetujui. Selesaikan keputusan T5.20 pada Pengaturan Owner sebelum mengisi persentase komisi. Hanya pesanan baru dengan mitra aktif bermodel komisi dan tarif positif yang mendapat tarif terkunci. Mitra pesanan diutamakan, lalu mitra klien. Pesanan harus selesai, memiliki invoice lunas dan tidak memiliki invoice terbuka. Nilai dihitung dari total pesanan dan dibulatkan ke bawah. Catat lunas hanya setelah transfer eksternal. Pajak, transfer dan pencatatan jurnal komisi dilakukan terpisah.

Gunakan Doit dalam mode test lebih dahulu. Isi API key sesuai mode dan signing secret, arahkan webhook payment.paid ke https://DOMAIN/api/doit/webhook. Pastikan proxy mempertahankan body asli dan header PayBridge-Signature. Mode test tidak melunasi invoice produksi. Periksa kesesuaian protokol dengan akun penyedia sebelum live. Mode live memeriksa ulang status ke penyedia sebelum alokasi dan jurnal. Transaksi berstatus review perlu rekonsiliasi.

## Cadangan

Atur jam UTC 0–23 di Pengaturan, misalnya 19 untuk pukul 02.00 WIB hari berikutnya. Kosongkan untuk menonaktifkan. Aplikasi memeriksa jadwal saat startup dan tiap 30 menit selama berjalan. Gunakan jam sepi, hindari perubahan file saat snapshot. Periksa ruang kosong, pindahkan cadangan ke penyimpanan terlindungi di luar host dan atur retensi sendiri. Retensi lokal opsional tersedia di menu Otomatisasi. Reminder izin memeriksa tanggal kedaluwarsa dalam 30 hari untuk owner dan klien dengan dokumen yang dirilis. Pengiriman eksternal mengikuti kanal aktif.

## Backup V16 dan S3

Jam backup tetap di Pengaturan. Di Otomatisasi nilai retensi 0 menyimpan semua backup. Nilai minimal 2 jika aktif. Hanya cadangan tercatat dari dashboard dan penjadwal V16 yang menjadi kandidat rotasi lokal. Backup manual npm run backup tetap jalur lokal yang terpisah. Jangan mengaktifkan retensi sebelum menguji pemulihan.

Untuk salinan eksternal, isi IH_S3_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID dan AWS_SECRET_ACCESS_KEY di environment runtime Coolify atau gunakan identitas IAM yang sesuai. Untuk layanan kompatibel S3 selain AWS isi IH_S3_ENDPOINT dengan HTTPS. SDK memakai path-style. Gunakan bucket privat, enkripsi penyimpanan dan izin terbatas ke prefix izinhukum/. File database, unggahan dan kunci integrasi termasuk di cadangan. Lindungi akses seperti ke server produksi. Setiap berkas dikirim sebagai PUT terpisah, SHA256.json dikirim terakhir. Jika unggahan gagal, cadangan lokal dipertahankan. Retensi remote diatur pada bucket. Untuk restore unduh satu prefix lengkap terlebih dahulu. Tidak ada restore otomatis dari URL publik.

Sesudah pemulihan, pesan yang sempat tertunda ditandai gagal untuk mencegah pengiriman ganda. Periksa sebelum mengulang. Atur variabel S3 hanya di runtime. Fitur ini membutuhkan redeploy saat environment berubah.
