# Hasil uji V16.0.0 • 16 Desember 2026

Node 24.24.0 di Linux. Instalasi bersih dengan opsi produksi Dockerfile berhasil. Seluruh skrip npm test lulus. Pengujian lokal menggunakan data buatan dan akun sementara.

| Pemeriksaan | Hasil |
|---|---|
| V14 ke V16 dan V15 ke V16 | Masing-masing aplikasi lama membuat database, lalu V16 dinyalakan dua kali. Klien, total pesanan, invoice, file dan relasi versi dokumen tetap terbaca. Konfigurasi formulir V15 tetap ada. PRAGMA integrity_check memberi ok. |
| API 7 peran | Login owner, admin, ops, finance, docs, mitra dan klien. Uji pembatasan owner serta blokir baca pesanan ops lulus. |
| CMS | Pemulihan revisi, publikasi, sitemap, dua halaman kota dan draf massal lulus. |
| Formulir | Penolakan pilihan salah, pemisahan akses file, penguncian naskah DOCX dan pemeriksaan kelompok tahap lulus. |
| Operasional | Kuota satu voucher, pemilihan PIC, persetujuan sebelum pencatatan pembayaran, kenaikan Platinum, pengingat staf, PDF penawaran, pencegahan konversi ulang, rekap periode dan penolakan pemakaian ulang TOTP lulus. |
| Integrasi simulasi | Webhook Doit sah, tanda tangan salah dan pengiriman ganda, email, WhatsApp, penundaan dan retry lulus. |
| Cadangan | Backup SQLite, penolakan checksum salah, bootstrap, pemeriksaan objek S3 dengan endpoint HTTP lokal, pengiriman manifest terakhir dan retensi dua folder lulus. |
| Chromium | Login, sidebar dalam dashboard, pengurutan bagian beranda, pratinjau, pengiriman formulir dan semua tab owner di 390 dan 1366 piksel tanpa kesalahan JavaScript yang terdeteksi. |
| ZIP | Kedua patch diuji dengan menimpa isi versi asal dan mencocokkan seluruh file dengan Full. |

Pemeriksaan browser, pencocokan arsip dan pengujian lintas versi dilakukan terpisah dari npm test. Belum ada uji Docker daemon, Coolify, GitHub Actions, data produksi, penyedia live, perangkat fisik, jadwal jangka panjang, aksesibilitas menyeluruh atau uji beban. Registri npm melaporkan peringatan deprecasi dependensi transitif jpeg-exif dan crypto-js. Jangan menganggap hasil ini sebagai sertifikasi keamanan maupun jaminan tidak kehilangan data.

Dokumentasi V15 berikut dipertahankan sebagai riwayat. Untuk batasan dan kemampuan terkini rujuk ADMIN-V16.md.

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
