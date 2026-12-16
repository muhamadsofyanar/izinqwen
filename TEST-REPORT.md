# Hasil uji V15

Lingkungan Linux dengan Node.js 24.24.0, SQLite bawaan, database sementara dan Chromium headless. Tidak ada salinan database atau file pelanggan produksi dalam ZIP masukan.

| Pemeriksaan | Hasil |
|---|---|
| Instalasi npm ci tanpa dependensi opsional, pemeriksaan sintaks JS aplikasi | Lulus |
| npm test, termasuk pengujian lama server/check.js | Lulus |
| Migrasi berulang pada skema V14 dengan data contoh lama | Lulus, baris lama tetap ada |
| Penolakan akses non-owner, rollback impor duplikat, CMS, voucher, tarif, komisi | Lulus pada kasus uji |
| API HTTP referral, form, PDF, sesi, OTP sekali pakai, pemulihan dan maintenance | Lulus |
| Simulasi Doit, Mailketing, Starsender | Lulus, webhook tanpa tanda tangan ditolak dan dua pengiriman sah mencatat satu pembayaran |
| PDF, QR dan DOCX | Teks PDF terbaca, QR dipindai kembali, DOCX dibuka dengan python-docx |
| Snapshot, restore ke target baru, bootstrap berulang, checksum rusak dan tujuan berisi data | Lulus |
| Chromium lokal dengan server aktif | Login, unggah CSV, simpan formulir, kirim jawaban, konfigurasi CMS, hitung estimasi dan halaman layanan lulus |
| Chromium lebar 390 px dengan respons home uji | Sembilan tab owner, unduh template Excel dan parsing kutipan CSV lulus |

Jalankan npm test untuk mengulang uji Node. Pemeriksaan browser dan pembacaan berkas dilakukan terpisah. Pengujian tidak mencakup setiap kombinasi peran dan setiap skenario operasional.

Belum diuji pada Docker daemon, GitHub Actions, Coolify, volume produksi, akun penyedia asli, pengiriman nyata, pencairan dana, laporan GA/Meta, instalasi PWA perangkat fisik, jadwal 24 jam, beban besar atau data historis produksi. Lakukan staging, cek versi protokol penyedia dan verifikasi rollback sebelum live.

Batas fungsi meliputi pertanyaan teks wajib, satu voucher global, komisi dengan transfer manual, arsip formulir terpisah dari pesanan, perubahan tampilan berbasis templat dan PWA tanpa transaksi offline. Dokumen yang dibuat adalah formulir pengajuan. Template perizinan resmi dan tanda tangan digital tidak disertakan.
