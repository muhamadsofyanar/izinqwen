# IzinHukum V15

Upgrade dari izinqwen-main.zip V14. Node.js 24, Express, SQLite bawaan Node, satu proses aplikasi. Tidak ada database produksi, akun siap pakai, kredensial atau unggahan pelanggan dalam paket.

Untuk sistem berjalan, mulai dari [deployment](DEPLOYMENT.md) dan [rollback](ROLLBACK.md). Jangan membuat volume kosong saat redeploy rutin. Untuk instalasi baru, siapkan variabel pada .env.example di lingkungan server. Aplikasi membaca process.env secara langsung.

- [Konfigurasi fitur dan penyedia](CONFIGURATION.md)
- [Template dan aturan impor](IMPOR.md)
- [Perubahan](CHANGELOG.md)
- [Hasil uji dan batasan](TEST-REPORT.md)
- [Migrasi otomatis](server/migrations/015.sql)

Jalankan npm ci --omit=optional --ignore-scripts lalu npm test. Untuk lokal tanpa HTTPS, gunakan NODE_ENV=development dan SESSION_COOKIE_SECURE=false pada mesin pengembangan saja. Jalankan npm start atau node --env-file=.env server/index.js. Pada Docker gunakan konfigurasi produksi bawaan dan HTTPS.

Masuk melalui /login lalu pilih Pusat layanan pada bilah samping. Pemilik mengelola konfigurasi V15 melalui /pusat. Portal V14 tetap menyediakan aktivitas operasional, tracking, CMS, pengguna, integrasi dan keuangan.
