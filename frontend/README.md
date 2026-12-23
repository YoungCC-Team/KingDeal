# KingDeal

> AXIS 2026 | Frontend Development Competition | GALAKSI 2026

## 1. Ringkasan proyek

**Smart Deals, Smarter Business.** KingDeal adalah prototipe frontend untuk digitalisasi King Aksesoris dalam kategori Business & Enterprise Digitalization, AXIS 2026.

## 2. Kategori studi kasus

**A. Business & Enterprise Digitalization.** KingDeal mendigitalisasi katalog, persediaan, tawar-menawar, transaksi, dan laporan penjualan toko aksesori.

## 3. Fitur utama

Portal pelanggan menyediakan katalog, varian, grosir campuran, Smart Bargaining otomatis, keranjang, checkout simulasi, notifikasi, profil, serta riwayat milik sendiri. Sistem menolak tawaran di bawah batas minimum, memberi harga balasan untuk tawaran di bawah ambang penerimaan, dan langsung menerima tawaran yang mencapai ambang. Admin mengatur batas harga eceran dan grosir di **Aturan tawar** serta melihat hasilnya di **Negosiasi**. Masa berlaku penawaran dan batas percobaan tersimpan setelah halaman dimuat ulang.

Menu admin mendukung tambah dan edit kategori serta produk, penonaktifan produk, penyesuaian stok, laporan barang cacat, pembayaran simulasi, dan pemrosesan pesanan. Laporan menggunakan tanggal Jakarta, snapshot harga dan modal saat checkout, serta filter kategori dan jenis penjualan. Pesanan lama tanpa snapshot jenis harga muncul sebagai **Riwayat tanpa jenis harga** pada filter laporan.

Menu **Produk** memiliki tab **Daftar Produk** untuk mengelola katalog dan melihat jumlah tersedia, serta tab **Stok** untuk menyaring stok per SKU, melihat nilai persediaan, mencatat stok masuk dan keluar, serta melakukan stok opname. **Riwayat Stok** menyimpan saldo sebelum dan sesudah serta membedakan tanggal aktivitas dari waktu pencatatan. Detail produk menampilkan jumlah minimum restock untuk kembali ke Stok Aman.

Riwayat **Barang Cacat** dapat diakses lewat **Keuangan** → **Lihat Detail Barang Cacat**. Admin dapat mencatat jenis dan penyebab kerusakan serta menyertakan hingga tiga foto bukti. Koreksi jumlah mencatat selisih stok, dan pembatalan mengembalikan barang yang dikonfirmasi layak jual ke saldo terkini. Estimasi kerugian memakai harga modal saat laporan dibuat dan ditampilkan terpisah dari laba kotor penjualan.

**Aturan Tawar** menyediakan kebijakan umum, pengaturan eceran dan grosir per produk, serta simulasi admin. Kebijakan umum mengatur izin tawar global, jumlah percobaan, durasi kesepakatan, jeda sesi, dan minimum grosir campuran. Aturan harga produk dibaca dari sumber yang sama dengan menu Produk. Riwayat pelanggan tersedia di menu **Negosiasi**.

Di **Negosiasi**, admin melihat satu baris per sesi dengan harga tawaran pelanggan dan hasil tawar otomatis. Tautan dari dasbor, pesanan, atau transaksi membuka riwayat dengan sesi terkait sebagai filter. Analisis keberhasilan dan konversi mengelompokkan sesi berdasarkan tanggal mulai di Asia/Jakarta. Omzet, laba kotor, dan potongan tertimbang memakai tanggal transaksi terbayar, khusus item yang terhubung ke penawaran dan masih memiliki pembayaran valid.

**Pesanan** memakai filter dan statistik berdasarkan tanggal Asia/Jakarta. Checkout menyimpan harga, modal, satuan, dan informasi pelanggan. Admin mengonfirmasi pesanan untuk mengurangi stok, lalu mencatat pembayaran simulasi untuk mengakui omzet. Pengiriman dan ambil di toko dengan pembayaran di muka harus lunas sebelum diproses. Pesanan tunai dapat disiapkan sebelum lunas dan harus dibayar sebelum diselesaikan. Pembatalan sebelum pengiriman atau penyerahan mengembalikan jumlah yang layak jual, mencatat barang rusak, dan mengeluarkan refund dari omzet aktif. Nota pesanan lunas dapat dicetak dari menu aksi. Pengiriman dicatat manual, pembayaran tetap simulasi, dan unggah bukti pembayaran belum tersedia.

**Keuangan** menyediakan ringkasan, riwayat transaksi, dan analisis profitabilitas berdasarkan periode Jakarta. Omzet produk dan HPP memakai snapshot pembayaran, dengan ongkos kirim dan refund ditampilkan terpisah. Refund dikelompokkan berdasarkan tanggal pengembalian dan mengoreksi penjualan aktif pada periode pembayaran asal. Analisis membagi transaksi campuran per item. Modal historis yang belum tercatat ditandai agar laba tidak ditampilkan sebagai angka pasti.

Di **Laporan**, admin dapat memilih Penjualan, Keuntungan, Stok, Barang Cacat, atau Negosiasi. Terapkan periode WIB dan filter, lalu gunakan pratinjau, unduhan PDF, ekspor XLSX, atau cetak. Dokumen memakai seluruh hasil filter dan total yang sama dengan halaman. Rekap stok membaca buku stok sampai akhir periode. Nilai persediaan memakai modal saat ini sebagai estimasi jika satuannya dapat dicocokkan. Snapshot historis yang belum lengkap ditandai dalam laporan.

**Dasbor Admin** mengikuti periode WIB untuk omzet, laba kotor, pesanan masuk, performa Smart Bargaining, dan produk terlaris. Antrean pesanan, kebutuhan restock, dan aktivitas terbaru memakai kondisi aktual. Filter periode diteruskan ke menu yang terkait. Dasbor membaca data bisnis dari Zustand dan LocalStorage pada origin browser yang sama.

### Data demo

Seed berisi 40 produk dalam lima kategori dengan SKU `KA-0001` hingga `KA-0040`, 10 pelanggan, 1 admin, 30 pesanan, 20 negosiasi, 8 laporan barang cacat, dan 15 notifikasi. Terdapat 22 transaksi terbayar dalam rentang 30 hari. Buku stok terdiri dari 70 pergerakan agar setiap produk memiliki saldo awal dan setiap transaksi terbayar serta laporan cacat memiliki catatan pengurangan. Dasbor memakai data transaksi untuk menghitung omzet dan laba kotor.

Admin dapat mengunggah foto produk JPG, JPEG, PNG, atau WEBP hingga 2 MB. Foto dikompresi dan disimpan di LocalStorage. Aset lama di `public/images/products/` tetap dapat dipilih melalui path seperti `/images/products/KA-0001.jpg`. Katalog dan detail menampilkan ikon kategori saat foto kosong atau gagal dimuat.

Minimum grosir campuran awal adalah 12 pcs dari gabungan produk di keranjang. Admin dapat mengubah minimum ini di menu **Aturan tawar**. Produk bersatuan pack memakai harga eceran dan dikecualikan dari hitungan minimum. Stok demo dicatat per SKU, sementara varian tercatat pada pilihan pelanggan, penawaran, keranjang, dan snapshot pesanan.

## 4. Teknologi yang digunakan

React, Vite, Tailwind CSS, Zustand, React Router, Zod, Recharts, dan Vitest. Data simulasi disimpan di LocalStorage.

### Struktur dan penyimpanan

- `src/data/` mendefinisikan skema Zod, katalog seed, riwayat seed, dan migrasi. Produk merujuk kategori dan aturan negosiasi melalui ID. Keranjang, pesanan, dan transaksi memakai ID produk dan pelanggan. Item pesanan dan transaksi menyimpan snapshot SKU dan harga yang berlaku saat pembelian.
- `src/stores/` mengelola data bisnis dengan Zustand persist dan menyimpan ID akun aktif secara terpisah. Versi 9 menambahkan deskripsi dan status kategori. Kategori lama yang belum memiliki status diberi status aktif dengan ID dan tautan yang sama. Versi 8 menambahkan default aturan tawar serta melengkapi relasi barang cacat dan waktu pesanan yang bisa dicocokkan dengan riwayat stok atau transaksi. Tawaran lama yang masih menunggu tinjauan di versi 1–6 tetap diproses menurut aturan harga tersimpan dan masa berlakunya. Akun, keranjang, stok, dan snapshot pesanan ikut dipertahankan. Jika penyimpanan lama gagal dibaca, data aslinya dipertahankan dan perubahan berikutnya hanya berlaku selama halaman terbuka. Gunakan profil browser baru untuk memulai dari data demo bawaan. Setelah upgrade dari sesi portal lama, masuk kembali satu kali.
- Versi 10 mendukung foto produk terkompresi, pergerakan Stok Awal, dan harga rujukan opsional untuk mendeteksi perubahan harga di keranjang. Migrasi mempertahankan path foto lama, ID, SKU, dan riwayat transaksi. Nilai kerugian barang cacat dihitung dari jumlah barang dikalikan snapshot modal per unit. Laporan lama tanpa bukti modal historis tetap tersimpan dengan nilai kerugian yang belum diketahui.
- Versi 11 melengkapi catatan pergerakan stok baru dengan nama produk, kategori, satuan, sumber, dan tanggal aktivitas. Riwayat lama tetap tersedia dengan metadata historis yang tercatat pada saat itu.
- Versi 12 menambahkan foto bukti terkompresi, riwayat koreksi, dan pembatalan laporan barang cacat. Laporan, foto, dan pergerakan stok disimpan bersama di LocalStorage. Data historis tetap tersedia sesuai informasi yang dicatat pada saat itu.
- Versi 13 menyimpan status global Smart Bargaining serta waktu kesepakatan, batas waktu sesi, dan snapshot aturan pada penawaran baru. Konfigurasi sebelumnya tetap tersedia. Simulasi admin memakai evaluator harga yang sama dan menyimpan percakapannya di state halaman.
- Versi 14 melengkapi snapshot identitas produk, pelanggan, dan batas percobaan untuk penawaran baru. Catatan lama tanpa ID sesi tampil berdasarkan ID penawaran saat pengelompokan tidak dapat dipastikan. Harga dan potongan historis dihitung dari snapshot penawaran atau item pesanan terkait yang tersedia.
- `src/services/authService.js` memvalidasi registrasi dan login. Kata sandi pelanggan baru disimpan sebagai hash PBKDF2 dengan salt unik per akun. Gunakan `localhost` atau HTTPS agar Web Crypto tersedia. Akun admin berasal dari seed dan memakai kredensial publik demo.
- `src/services/customerCommerce.js` memisahkan data belanja per pelanggan, memvalidasi stok dan penawaran, serta mencatat transaksi simulasi. Tindakan di store memakai ID sesi dan memeriksa role sebelum membaca atau mengubah catatan milik akun.
- `src/routes/` mengatur layout dan simulasi akses peran. `src/components/` menyimpan komponen antarmuka bersama. `src/features/` menampung fitur autentikasi demo, katalog, dan agregasi metrik dasbor.
- `src/tests/` mencakup kontrak data seed, data stok, laba kotor, persistensi, dan alur rute demo.

Seluruh data adalah demonstrasi dalam satu lingkungan browser. Perubahan LocalStorage disalin ke tab lain pada origin yang sama ketika browser mengirimkan event penyimpanan. Autentikasi dan akses peran merupakan simulasi antarmuka. Harga modal, sesi, dan aturan negosiasi di LocalStorage dapat diperiksa atau diubah melalui browser. Implementasi produksi memerlukan autentikasi, otorisasi, serta validasi harga dan transaksi di backend.

- Versi 15 menambahkan riwayat tindakan pesanan, catatan pengiriman dan pembatalan, referensi item pada pergerakan stok, serta snapshot total pembayaran. Riwayat pesanan lama menampilkan waktu yang memang tersedia.

## 5. Alur pengguna

1. Masuk sebagai admin. Di **Produk** → **Stok**, pilih Jepit Rambut Mutiara dan gunakan **Stok Opname** untuk menetapkan 100 pcs. Di tab **Daftar Produk**, periksa modal Rp5.000, eceran Rp12.000, minimum tawar eceran Rp9.500, dan ambang penerimaan otomatis Rp11.000.
2. Keluar lalu masuk sebagai pelanggan dengan akun demo atau akun baru. Pilih varian Jepit Rambut Mutiara, jumlah 5 pcs, dan tawar Rp10.000 per pcs. Terima harga balasan Rp10.500, masukkan ke keranjang, lalu buat pesanan.
3. Masuk kembali sebagai admin dan buka pesanan itu. Checkout menyimpan snapshot harga dan membuat status **Menunggu**. Tekan **Konfirmasi pesanan** untuk mencatat stok 100 → 95 pcs. Tekan **Konfirmasi pembayaran** untuk mengakui pendapatan Rp52.500, harga pokok Rp25.000, dan laba kotor Rp27.500 di **Keuangan**.
4. Lanjutkan status pesanan sesuai metode penerimaan. Pembatalan sebelum barang diserahkan atau dikirim mengembalikan stok yang sebelumnya dikurangi. Jika sudah dibayar, pembatalan menandai pembayaran sebagai dikembalikan dan mengeluarkan transaksi dari penjualan yang diakui.
5. Kembali ke akun pelanggan untuk melihat status pesanan dan notifikasi. Gunakan profil browser dan origin yang sama agar kedua akun memakai data demo yang sama.

Untuk demonstrasi tanpa transaksi, masuk sebagai admin dan buka **Aturan Tawar → Simulasi Negosiasi**. Pilih Jepit Rambut Mutiara, harga eceran, jumlah 5 pcs, dan tawarkan Rp10.000 per pcs. Dengan aturan demo, KingDeal memberi tawaran balik Rp10.500. Klik **Terima Tawaran** untuk melihat proyeksi omzet Rp52.500 dan laba kotor Rp27.500. Pilih **Reset Simulasi** untuk menguji sesi baru atau buka **Edit Aturan Produk → Simulasikan Rancangan** untuk menguji perubahan sebelum disimpan.

## 6. Menjalankan karya

Gunakan Node.js 24 atau versi LTS yang kompatibel (20.19+ atau 22.13+ pada masing-masing jalur), serta npm.

```bash
npm ci
npm run dev
```

Buka alamat yang dicetak Vite. Gunakan `npm run lint`, `npm test`, `npm run format:check`, dan `npm run build` untuk memeriksa proyek. Hasil build berada di `dist/`. Untuk menguji build lokal, jalankan `npm run preview`.

### Konfigurasi deployment

Satu proyek Vite menghasilkan satu direktori `dist/` untuk kedua portal. `vercel.json` mengarahkan permintaan SPA ke `index.html` agar rute seperti `/customer/products/:id` dan `/admin/dashboard` dapat dibuka atau dimuat ulang pada domain yang sama. Deployment Vercel belum dijalankan.

## 7. Pengujian fungsional

Suite Vitest mencakup login dan hak akses, pengelolaan stok, negosiasi, checkout, pembatalan, pembayaran simulasi, notifikasi, dan laporan. Panduan pengujian dan checklist tersedia dalam folder [docs](docs/).

## 8. Tautan karya

- [Repository YoungCC](https://github.com/auliaagustinasaputri-del/YoungCC)
- [Panduan penggunaan](docs/PANDUAN-PENGGUNAAN.md)
- [Checklist pengumpulan AXIS 2026](docs/CHECKLIST-PENGUMPULAN.md)

## 9. Akun demonstrasi untuk juri

Halaman utama langsung membuka katalog. Pengunjung dapat melihat produk dan mengisi keranjang. Sistem meminta login saat pengunjung akan menawar, checkout, atau membuka data akun. Setelah masuk, pelanggan kembali ke kegiatan yang dibukanya tadi. Admin mengakses `/admin` untuk masuk ke dasbor. Pelanggan bisa membuat akun fiktif melalui `/register`. Bagikan kredensial demo kepada juri melalui kanal pengumpulan privat.

**Ingat saya** menyimpan sesi di LocalStorage. Jika kosong, sesi bertahan saat refresh tab yang sama melalui SessionStorage. Logout mengakhiri sesi aktif dan mempertahankan akun serta data bisnis.

## 10. Tim pengembang

YoungCC.

## 11. Lisensi dan atribusi

Ekspor [Figma YoungCC](https://www.figma.com/design/uzm5m3H45s8qG0yPjYIkjf/YoungCC?node-id=0-1) menjadi acuan etalase dan dasbor. `public/images/auth-editorial.png` dibuat dengan ImageGen sebagai foto editorial autentikasi. Etalase memakai penanda foto sampai aset produk asli terpisah tersedia.

Prompt foto editorial yang digunakan di ImageGen bawaan:

> Portrait editorial photograph for a premium Indonesian accessories store login panel. Small gold titanium hoop earrings, fine gold chains and cream pearls styled on dark espresso satin and warm ivory travertine, soft directional amber studio light, realistic materials, rich restrained black and gold palette, generous dark space at the upper edge for UI overlay, no logo, no text, no watermark.
