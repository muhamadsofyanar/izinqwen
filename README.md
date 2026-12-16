# IzinHukum V16

Upgrade langsung dari izinqwen-main.zip V14 atau IzinHukum-V15-Full.zip. Node.js 24, Express, SQLite bawaan Node, satu proses aplikasi. Tidak ada database produksi, akun siap pakai, kredensial atau unggahan pelanggan dalam paket.

Untuk sistem berjalan, mulai dari [deployment](DEPLOYMENT.md) dan [rollback](ROLLBACK.md). Jangan membuat volume kosong saat redeploy rutin. Untuk instalasi baru, siapkan variabel pada .env.example di lingkungan server. Aplikasi membaca process.env secara langsung.

- [Konfigurasi fitur dan penyedia](CONFIGURATION.md)
- [Template dan aturan impor](IMPOR.md)
- [Perubahan](CHANGELOG.md)
- [Hasil uji dan batasan](TEST-REPORT.md)
- [Migrasi dasar](server/migrations/015.sql) dan [migrasi V16](server/migrations/016.sql)

Jalankan npm ci --omit=optional --ignore-scripts lalu npm test. Untuk lokal tanpa HTTPS, gunakan NODE_ENV=development dan SESSION_COOKIE_SECURE=false pada mesin pengembangan saja. Jalankan npm start atau node --env-file=.env server/index.js. Pada Docker gunakan konfigurasi produksi bawaan dan HTTPS.

Masuk melalui /login lalu pilih Pusat layanan pada bilah samping. Pemilik mengelola konfigurasi V16 melalui /pusat. Portal V14 tetap menyediakan aktivitas operasional, tracking, CMS, pengguna, integrasi dan keuangan.

## Rilis 16.0.0

Mulai dari [Panduan administrator](ADMIN-V16.md). Gunakan satu paket yang sesuai. Full adalah seluruh root repositori. Patch-from-V14 ditujukan untuk isi folder izinqwen-main dari arsip pengguna dan sudah mencakup V15. Patch-from-V15 ditujukan untuk root Full V15. Jangan menumpuk kedua patch. Versi sumber yang diubah sendiri perlu ditinjau melalui git diff.

Nama berkas internal seperti v15.js, /api/v15, restore15.js dan Template-V15.xlsx tetap dipakai untuk kompatibilitas. Dependensi tambahan otpauth dan @aws-sdk/client-s3 dikunci di package-lock.json. Perubahan harga, konten, alur, tata letak, formulir, aturan, dan sakelar fitur tersimpan di SQLite. Perubahan kode, dependensi, variabel server, atau penyedia baru memerlukan deployment.
