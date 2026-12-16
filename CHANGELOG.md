# V16.0.0 • 16 Desember 2026

- Upgrade langsung dari V14 atau V15. Migrasi 016 menambah tabel dan indeks tanpa membangun ulang data lama.
- Dashboard utama terhubung ke Pusat layanan melalui sidebar. Tema gelap, indikator notifikasi SSE, filter tabel dan navigasi sesuai peran.
- Editor tata letak delapan bagian, pratinjau, halaman mandiri, batch per kota, revisi dan sitemap.
- Formulir bertipe, lampiran privat, alur per layanan, template surat PDF/DOCX dan arsip isi saat pengajuan.
- Penawaran paket PDF dan konversi draf, riwayat kontak, pengingat tim, voucher berkuota, penugasan ops, SLA dan kalender.
- Rekap periode, Excel, cetak PDF, permintaan pencairan dan persetujuan, QR referral serta target tingkat.
- Antrean, penundaan dan pengulangan pesan. Pemeriksaan ulang Doit. Sakelar fitur, matriks pembatasan, TOTP, retensi backup dan opsi S3.
- Dependensi tambahan otpauth dan @aws-sdk/client-s3. Tinjau ADMIN-V16.md sebelum aktivasi.

# V15.0.0 • 16 Desember 2026

Basis izinqwen-main.zip V14.0.0. Tidak ada dependensi runtime baru.

- Portal lama tetap menjadi pintu masuk. Tambahan /pusat memisahkan fungsi berdasarkan owner, mitra dan pengguna. Termasuk rekap bulanan, sesi perangkat, versi, kapasitas volume dan pengaturan pemeliharaan.
- CMS ditambah editor teks statis, banner teks, warna tombol, navigasi, footer, gambar OG, analitik berbasis persetujuan dan kalkulator voucher. Artikel, logo, testimoni, halaman Wilayah, sitemap dan tracking memakai modul lama.
- Impor dan ekspor Excel/CSV dengan tujuh format master. Ekspor operasional tambahan, pemeriksaan duplikat dan validasi transaksional.
- Formulir per layanan, checklist, PDF, DOCX, registrasi QR, reminder masa izin, referral, harga tingkat, komisi dan catatan pembayaran komisi.
- Verifikasi email, 2FA email, pemulihan non-owner, pencabutan sesi, pembatasan grup API, audit dan pemulihan draf CMS.
- Backup terjadwal dan pemulihan pada volume kosong. Migrasi aditif server/migrations/015.sql, pengujian HTTP, CI GitHub, manifest PWA dan halaman offline.
- Doit, Mailketing dan Starsender memakai kanal V14. Penambahan pesan verifikasi dan pengujian simulasi. Tidak ada kunci penyedia dalam paket.
