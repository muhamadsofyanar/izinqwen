# Panduan administrator IzinHukum 16.0.0

## Sesudah upgrade

1. Pastikan jumlah akun, invoice, klien dan dokumen sama dengan kondisi sebelum upgrade. Uji satu dokumen lama.
2. Buka /app dengan akun owner. Sidebar Pusat layanan menampilkan alat yang sesuai peran. Tautan /pusat tetap tersedia. Tombol ◐ memilih mode gelap atau terang lokal.
3. Periksa Pengaturan Owner, khususnya MIGRASI dan T5.20. Keputusan lama tidak diubah. Tentukan tarif dan batasan melalui dashboard.
4. Buka Otomatisasi. Aktifkan fitur sesuai kebutuhan. Sakelar mengendalikan proses baru, sedangkan arsip dan fungsi dasar tertentu tetap tersedia. Menonaktifkan pesan operasional tidak mematikan OTP. Menonaktifkan otomatisasi menghentikan pengingat operasional bawaan, PIC, follow-up dan kenaikan tingkat. Backup dan reminder izin memiliki jadwal tersendiri.
5. Pastikan alamat PUBLIC_URL benar, email dapat diterima dan integrasi pembayaran memakai mode yang sesuai.

## Website

- Pada Desain website, geser atau gunakan panah untuk mengurutkan layanan, profil, portofolio, alur, testimoni, FAQ, kontak serta artikel dan wilayah. Atur visibilitas, font, ukuran paragraf dan favicon JPEG. Periksa pratinjau ponsel dan desktop, lalu terbitkan. Hero, header dan elemen interaktif tetap mengikuti templat agar alur pemesanan terjaga.
- Pada Halaman & media, unggah JPEG maksimal 1,2 MB. Gunakan slug huruf kecil, angka dan tanda hubung. Halaman terbit tersedia di /halaman/slug dan sitemap. Hubungkan dari navigasi dengan format Nama|/halaman/slug. Pilih beberapa halaman untuk diterbitkan atau dijadikan draf bersama.
- Halaman per kota memakai layanan aktif, satu kota per baris dan variabel {{kota}} serta {{layanan}}. Maksimal 100 kota per proses. Periksa klaim layanan dan isi tiap halaman sebelum publikasi. Slug ganda membatalkan batch.
- Riwayat menampilkan hingga 150 revisi terbaru dari tata letak, halaman mandiri dan naskah surat. Pemulihan menambah revisi. Artikel, testimoni, logo dan konten lama tetap melalui Website. Media yang belum diterbitkan hanya dapat dilihat pengelola.

## Formulir dan dokumen

Di Editor formulir pilih layanan, isi satu pertanyaan per baris. Semua wajib. Contoh yang bisa dipakai untuk pengujian

```text
Nama lengkap
Email|email
Tanggal|date
Modal|number
Bentuk|select|PT;CV;Yayasan
Persetujuan|check
Lampiran|file
```

Tipe file menerima PDF, JPEG, PNG dengan batas total 1 MiB per pengiriman di antarmuka. Lampiran disimpan dalam SQLite, dapat diunduh pemilik dan pengirim. Gunakan pemeriksaan berkas tambahan pada infrastruktur bila diperlukan. Tipe dikenali dari awalan file, tanpa pemindaian antivirus.

Checklist dan alur dipakai saat membuat pesanan baru. Tulis alur dalam bentuk nomor kelompok|tipe|nama. Mulai dari 1 dan gunakan nomor berulang untuk tahap paralel. Tipe yang didukung internal, client, third dan qa. Pesanan lama memiliki salinan tahap sendiri.

Di Template surat, pilih layanan lalu gunakan contoh surat kuasa atau pernyataan. Sesuaikan naskah, ganti bagian dalam tanda kurung siku dan tinjau sebelum publikasi. Variabel {{Nama lengkap}} harus sama dengan label. Tersedia {{layanan}}, {{nomor}} dan {{tanggal}}. Kosongkan template untuk memakai daftar jawaban. Naskah disimpan saat pengiriman. Keluaran PDF dan DOCX dibuat dari template teks. Tidak tersedia impor templat DOCX bebas atau tanda tangan digital. QR mengecek registrasi, bukan keabsahan hukum. Jangan gunakan contoh sebagai surat final tanpa peninjauan.

## Penjualan dan operasional

- Kelola prospek pada menu Leads. Di Penawaran pilih prospek, tulis catatan dan tanggal tindak lanjut. Sistem mengingatkan owner dan ops. Tidak ada pesan langsung otomatis ke prospek. Pilih beberapa layanan berharga publik untuk penawaran paket PDF selama 14 hari. Konversi memakai profil klien yang sudah terhubung atau mencocokkan nomor telepon melalui alur V14. Periksa identitas lebih dahulu. Konversi menghasilkan draf pesanan dan dibatasi satu kali. Bila pembuatan pesanan gagal setelah konversi klien, profil klien tetap tersimpan.
- Voucher memakai kode kapital, masa berlaku UTC, minimum nilai, layanan tertentu atau semua, persentase dan kuota. Kuota nol berarti tanpa batas. Kode diberikan saat membuat pesanan langsung dari harga publik. Simulasi tidak memakai kuota. Draf yang telah dibuat memakai kuota termasuk bila kemudian dibatalkan. Harga terendah mengikuti minimum layanan. Satu kode per pesanan. Voucher global lama tetap berlaku.
- PIC otomatis memilih ops aktif dengan pesanan berjalan paling sedikit. Atur hari pengingat SLA di Otomatisasi. Kalender menampilkan sampai 500 pesanan aktif. Status dan perpindahan tahap tetap melalui papan kerja. Gunakan Laporan untuk periode, omzet pesanan, estimasi margin layanan selesai, arus kas jurnal KAS dan konversi prospek. Ekspor Excel atau pilih Simpan sebagai PDF pada dialog cetak.
- Menu Pencairan menampilkan komisi yang dapat diajukan per pesanan. Owner meninjau, menyetujui atau menolak. Transfer dan pajak di luar aplikasi. Setelah transfer, catat lunas di Komisi. Penolakan bersifat final pada tampilan saat ini. Jalur lama untuk komisi tanpa pengajuan tetap tersedia. Kenaikan otomatis memakai total pesanan selesai yang langsung memiliki partner_id, tanpa penurunan otomatis. Ambang Gold dan Platinum nol menonaktifkan kenaikan. Bronze lama tidak dinaikkan otomatis.

## Keamanan dan pemantauan

- Hak akses menerapkan daftar larangan tambahan per grup API. Baca berlaku untuk GET/HEAD, tulis untuk POST/PUT/PATCH dan hapus untuk DELETE. Peran awal tetap berlaku. Endpoint ringkasan dan grup terkait perlu ditinjau terpisah. Jangan memberi peran admin hanya untuk mengaktifkan satu aksi.
- Authenticator memerlukan kata sandi, pemindaian QR dan kode enam digit. Saat aktif, TOTP menggantikan kode email pada login. Untuk menonaktifkan gunakan kata sandi dan kode baru. Simpan kunci cadangan secara terlindungi. Tidak ada kode pemulihan darurat sekali pakai. Verifikasi akses cadangan sebelum mengaktifkan pada satu-satunya owner.
- Ikon lonceng diperbarui melalui koneksi SSE tiap 10 detik. Otomatisasi menampilkan uptime, ukuran database, Node.js dan kode error. Ruang volume ada di Sistem.
- Pesan & transaksi menyimpan format WhatsApp dan email. Variabel {{nama}}, {{judul}}, {{pesan}} dan {{portal}} mengikuti penerima serta isi notifikasi. Hindari data sensitif dalam template. Penundaan 0–10.080 menit. Antrean diperiksa setiap menit, hingga empat percobaan dengan jeda meningkat. Status sent berarti penyedia menerima permintaan. Cek status eksternal sebelum mengulang pengiriman yang terputus.
- Untuk Doit pending gunakan Periksa ke penyedia. ID, referensi, jumlah dan status lunas harus cocok. Mode test tidak mencatat pembayaran nyata. Tinjau review secara manual. Jangan menyalin kunci integrasi ke repositori.
