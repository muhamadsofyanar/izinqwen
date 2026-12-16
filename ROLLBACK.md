# Pemulihan dan rollback

1. Bekukan transaksi, hentikan pengiriman baru dan simpan salinan kondisi terkini. Catat pembayaran, perubahan izin dan unggahan yang terjadi setelah cadangan. Jangan menjalankan V14 dan V16 bersamaan pada volume yang sama.
2. Siapkan volume baru dan salinan cadangan tepercaya. Pertahankan mount internal /persist agar path dokumen tetap sama. Cadangan menyertakan data/izinhukum.db, data/integrations.key bila integrasi aktif, storage dan SHA256.json. Checksum mendeteksi kerusakan, bukan keaslian pengirim.
3. Pemulihan otomatis V16 bersifat opt-in. Mount cadangan hanya-baca misalnya /recovery/PIH-snapshot, gunakan volume baru kosong untuk /persist dan set RESTORE_FROM=/recovery/PIH-snapshot. Saat startup V16 memeriksa checksum dan integritas SQLite, menghapus sesi dan kode sekali pakai pada salinan, lalu menempatkan data di volume kosong. Jika tujuan berisi data, proses ditolak. Hapus RESTORE_FROM setelah berhasil. Bila proses terputus, simpan volume gagal untuk diperiksa dan coba pada volume baru.
4. Untuk rollback penuh ke V14 atau V15, jalankan alat dari paket V16 di container pemulihan Node 24 dengan perintah di bawah. Tujuan harus belum ada. Gunakan cadangan pra-upgrade. Salin isi hasil pemulihan ke volume kosong yang dipasang sebagai /persist, pastikan UID 1000 punya akses. Deploy commit lama dengan variabel lama.

```sh
node server/restore15.js /recovery/PIH-snapshot /recovery/hasil-baru
```

5. Verifikasi /healthz, akun, jumlah data, file dokumen, konfigurasi pembayaran dan saldo. Rekonsiliasi perubahan setelah waktu backup sebelum kembali menerima transaksi. Jangan menghapus volume lama sampai hasil diverifikasi. Rollback ke snapshot dapat kehilangan transaksi setelah waktu snapshot jika belum direkonsiliasi. Tidak disediakan skrip DROP untuk menghapus tabel V16.
