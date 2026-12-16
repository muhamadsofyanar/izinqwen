# Impor dan ekspor V15

Gunakan templates/Template-V15.xlsx atau salah satu dari tujuh CSV UTF-8. Template kosong, baris pertama wajib dipertahankan. Di /pusat#files pilih modul, unggah berkas, lalu konfirmasi setelah memeriksa data. Pilihan format Excel/CSV menentukan format unduhan. Sistem mengambil lembar bernama sesuai modul atau lembar pertama. Untuk memasukkan dua lembar Layanan dan Website sekaligus, gunakan menu impor lama pada Website.

Maksimum 3 MB dan 500 baris data per lembar, dengan batas tambahan payload JSON server 2 MB. Gunakan teks dan angka biasa tanpa formula. CSV memakai koma, tanda kutip ganda dan penggandaan tanda kutip di dalam teks. Simpan nomor telepon dan kode sebagai teks. Uji pada salinan data terlebih dahulu.

| Lembar | Aturan |
|---|---|
| Layanan | kode unik 2–40 karakter, nama dan kategori wajib. publik ≥ minimum ≥ mitra, semua bulat positif atau ketiganya kosong. alur dapat diisi pt, cv, yayasan, ringkas. syarat dapat diisi badan, pajak, brief, kosong. populer 0 atau 1, maksimal enam. |
| Website | jenis, judul dan isi wajib. tayang 0 untuk draf, 1 untuk publik. Kode layanan aktif wajib untuk Paket dan Proyek. Unggah gambar di CMS. |
| Klien | code dan name wajib. Nomor dan email divalidasi bila ada. |
| Mitra | code dan name wajib. tier Silver, Gold atau Platinum. model reseller atau komisi. |
| Vendor | name wajib dan unik pada impor. |
| Prospek | name wajib dan unik pada impor. Status awal lead_baru. |
| Harga tingkat | code layanan aktif, tier dan price bulat positif sampai harga minimum. Mengganti tarif pada pasangan kode dan tingkat yang sama. |

Impor tambahan selain Layanan dan Website mengikuti keputusan MIGRASI di Pengaturan Owner. Validasi server dan transaksi membatalkan seluruh batch jika terdapat kesalahan. Layanan dan Website menerapkan pratinjau dan melewati entri lama. Modul master lain menolak duplikat. Impor profil tidak membuat akun atau kata sandi.

Ekspor layanan dengan alur atau checklist yang tidak sama dengan preset ditandai khusus. Petakan kembali ke preset sebelum impor. Berkas Excel/CSV tidak menggantikan backup. Pesanan, dokumen, invoice, pembayaran dan pengeluaran tersedia untuk ekspor. Masukkan transaksi dan file melalui alur asli agar otorisasi, jurnal, status dan relasi terjaga. Jangan bagikan ekspor yang berisi informasi pribadi.
