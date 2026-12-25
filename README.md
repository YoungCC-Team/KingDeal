# KingDeal: Platform Manajemen Penjualan dan Analisis Profitabilitas King Aksesoris dengan Smart Bargaining System

> AXIS 2026 | Frontend Development Competition | GALAKSI 2026

**Kategori:** A — Business & Enterprise Digitalization

**Tim:** YoungCC

**Perguruan Tinggi:** Universitas Islam Negeri Sultan Syarif Kasim Riau

**Status proyek:** Siap dinilai

## 1. Ringkasan Proyek

KingDeal merupakan aplikasi web yang dikembangkan untuk mendukung digitalisasi proses bisnis King Aksesoris. Pengelolaan katalog, negosiasi harga secara manual, pencatatan transaksi, dan pemantauan persediaan menjadi tantangan dalam menjaga efisiensi operasional serta profitabilitas usaha.

KingDeal menghadirkan Smart Bargaining System sebagai fitur unggulan yang memungkinkan pelanggan melakukan negosiasi harga secara otomatis berdasarkan kebijakan harga yang ditetapkan pengelola toko. Sistem ini mengintegrasikan katalog produk, pembelian eceran dan grosir, pengelolaan pesanan, persediaan, serta analisis profitabilitas dalam satu platform. KingDeal ditujukan bagi pelanggan dan pengelola King Aksesoris untuk menciptakan pengalaman transaksi yang lebih fleksibel, terstruktur, dan efisien.

## 2. Kategori Studi Kasus

**Kategori A — Business & Enterprise Digitalization**

KingDeal berfokus pada digitalisasi proses bisnis UMKM melalui integrasi pengelolaan produk, negosiasi harga, transaksi penjualan, persediaan, dan laporan keuangan.

Pemilihan kategori ini didasarkan pada kebutuhan pengelola usaha untuk mempermudah aktivitas penjualan, meningkatkan efisiensi pencatatan, serta mendukung pengambilan keputusan berdasarkan informasi transaksi dan profitabilitas.

## 3. Fitur Utama

### Fitur Unggulan — Smart Bargaining System

Pelanggan dapat menawar harga per unit pada produk yang bertanda **Bisa ditawar**. Sistem memvalidasi jumlah, varian, dan harga penawaran sebelum mengevaluasinya berdasarkan aturan Admin.

- Penawaran valid yang mencapai ambang penerimaan diterima otomatis.
- Penawaran valid di bawah ambang penerimaan mendapat penawaran balik otomatis.
- Penawaran di luar rentang yang diizinkan akan ditolak saat validasi.
- Harga kesepakatan dapat digunakan untuk pembelian sesuai produk, varian, dan jumlah yang disepakati selama masih berlaku.
- Batas percobaan dan masa berlaku penawaran mengikuti pengaturan Smart Bargaining.

| No. | Fitur | Peran pengguna | Keterangan |
| --- | --- | --- | --- |
| 1 | Smart Bargaining System | Pelanggan dan Admin | Mengajukan tawaran, menerima respons otomatis, dan memantau hasil negosiasi berdasarkan aturan harga toko. |
| 2 | Katalog publik | Pengunjung dan pelanggan | Membuka beranda, katalog, dan detail produk tanpa login. |
| 3 | Pencarian, filter, dan pengurutan | Pelanggan dan Admin | Mencari produk berdasarkan kata kunci, kategori, atau harga serta menyaring data operasional. |
| 4 | Harga eceran dan grosir campuran | Pelanggan | Menghitung harga grosir dari gabungan jumlah produk yang memenuhi syarat. |
| 5 | Keranjang dan checkout | Pengunjung dan pelanggan | Menyimpan pilihan produk dan varian, mengubah jumlah sesuai stok, serta melihat total dan penghematan. Checkout memerlukan login. |
| 6 | Click and Collect | Pelanggan | Memesan secara online dan mengambil barang di toko setelah pesanan siap. |
| 7 | Metode pembayaran | Pelanggan dan Admin | Mendukung simulasi QRIS dan Transfer Bank serta opsi Bayar di Toko. Status pembayaran dicatat terpisah dari status pesanan. |
| 8 | Riwayat dan notifikasi | Pelanggan dan Admin | Memantau perubahan status pesanan, pembayaran, dan penawaran sesuai peran. |
| 9 | Manajemen produk dan kategori | Admin | Mengelola foto, kategori, varian, harga jual, dan harga modal produk. |
| 10 | Manajemen persediaan | Admin | Meninjau stok, mutasi persediaan, hasil stok opname, kebutuhan restock, dan catatan barang cacat. |
| 11 | Pengaturan Smart Bargaining | Admin | Mengatur aturan harga, ambang penerimaan, batas percobaan, dan masa berlaku penawaran. |
| 12 | Manajemen pesanan | Admin | Mengonfirmasi pesanan, menangani pembayaran, menandai barang siap diambil, serta menyelesaikan atau membatalkan pesanan. |
| 13 | Dashboard dan analisis profitabilitas | Admin | Meninjau omzet, laba kotor, margin, dan kinerja negosiasi. |
| 14 | Laporan bisnis | Admin | Menyaring laporan penjualan, keuntungan, stok, dan negosiasi serta mengekspornya ke PDF atau Excel. |

## 4. Teknologi yang Digunakan

| Teknologi | Kegunaan |
| --- | --- |
| HTML5 | Struktur antarmuka website |
| CSS3 dan Tailwind CSS | Styling, layout, dan responsivitas |
| JavaScript | Logika aplikasi dan interaksi pengguna |
| React | Pengembangan antarmuka berbasis komponen |
| Vite | Development server dan production build |
| React Router | Navigasi dan pengelolaan rute |
| Zustand | Pengelolaan state aplikasi |
| React Hook Form | Pengelolaan formulir |
| Zod | Validasi data dan input |
| Recharts | Visualisasi data dan grafik bisnis |
| Lucide React | Ikon antarmuka |
| ExcelJS | Ekspor laporan Excel |
| jsPDF dan jsPDF-AutoTable | Pembuatan laporan PDF |
| Vitest | Pengujian otomatis |
| ESLint | Pemeriksaan kualitas kode |
| Git dan GitHub | Version control dan kolaborasi tim |
| Vercel | Hosting dan deployment |

- Sumber Data

KingDeal menggunakan data contoh yang mencakup 40 produk dalam lima kategori, akun pengguna, persediaan, pesanan, transaksi, dan riwayat negosiasi.

Data bisnis dikelola menggunakan Zustand dan LocalStorage, sedangkan SessionStorage digunakan untuk mendukung penyimpanan sesi dan keranjang tamu.

KingDeal merupakan prototipe frontend fungsional yang belum terhubung dengan backend, database terpusat, atau payment gateway. Pembayaran digital bersifat simulasi dan tidak melibatkan perpindahan dana sungguhan.

- Hosting: Vercel

## 5. Alur Pengguna

### A. Alur Pelanggan

1. Pengunjung membuka website KingDeal.
2. Pengunjung menjelajahi katalog, mencari produk, dan menggunakan filter.
3. Pelanggan memilih produk, varian, serta jumlah pembelian.
4. Pelanggan melakukan login atau registrasi apabila ingin mengajukan penawaran atau checkout.
5. Pelanggan mengajukan penawaran melalui Smart Bargaining.
6. Sistem mengevaluasi penawaran dan memberikan respons otomatis.
7. Pelanggan menerima harga kesepakatan dan memasukkan produk ke keranjang.
8. Pelanggan melanjutkan checkout dan memilih metode pembayaran.
9. Pesanan tercatat dan menunggu konfirmasi Admin.
10. Pelanggan memantau status pesanan hingga barang siap diambil di toko.

### B. Alur Admin

1. Admin masuk melalui halaman login Admin.
2. Admin mengakses dashboard untuk melihat ringkasan aktivitas bisnis.
3. Admin mengelola produk, kategori, harga, dan persediaan.
4. Admin menetapkan kebijakan Smart Bargaining.
5. Admin memantau aktivitas dan hasil negosiasi pelanggan.
6. Admin mengonfirmasi pesanan yang masuk.
7. Persediaan diperbarui secara otomatis ketika pesanan dikonfirmasi.
8. Admin mengelola pembayaran dan status pesanan hingga selesai.
9. Admin memantau hasil transaksi, omzet, laba kotor, serta performa penjualan melalui menu Keuangan dan Laporan.

### C. Skenario Demonstrasi Smart Bargaining

Contoh menggunakan produk Gelang Titanium dengan konfigurasi harga bawaan:

| Komponen | Nilai |
| --- | ---: |
| Harga eceran per unit | Rp120.000 |
| Harga modal per unit | Rp75.000 |
| Ambang penerimaan otomatis | Rp115.000 |
| Harga yang diajukan pelanggan | Rp110.000 |
| Harga balasan otomatis | Rp115.000 |
| Jumlah pembelian | 2 pcs |
| Total harga normal | Rp240.000 |
| Total harga kesepakatan | Rp230.000 |
| Penghematan pelanggan | Rp10.000 |
| Harga pokok penjualan | Rp150.000 |
| Laba kotor toko | Rp80.000 |
| Margin laba kotor | 34,78% |

Skenario tersebut menunjukkan bagaimana Smart Bargaining mengintegrasikan hasil negosiasi dengan transaksi penjualan, persediaan, dan analisis profitabilitas bisnis.

Nominal dapat berubah mengikuti konfigurasi harga yang ditetapkan Admin.

## 6. Menjalankan Karya

### Persyaratan Sistem

- Node.js 24 atau versi kompatibel sesuai konfigurasi package.json.
- npm.
- Git.
- Browser modern seperti Google Chrome, Microsoft Edge, atau Mozilla Firefox.

### Instalasi

Clone repository:

```bash
git clone https://github.com/YoungCC-Team/KingDeal.git
```

Masuk ke direktori proyek:

```bash
cd KingDeal/frontend
```

Instal dependency:

```bash
npm ci
```

Jalankan development server:

```bash
npm run dev
```

Buka alamat berikut pada browser:

```text
Setelah server berjalan, buka halaman berikut di browser:

- [Beranda Customer](http://localhost:5173/)
- [Login Admin](http://localhost:5173/admin/login)

Jika Vite memakai port lain, gunakan alamat yang ditampilkan di terminal.
```

> **Catatan pengujian:** Gunakan browser, profil browser,
> dan domain yang sama saat menguji alur Customer dan Admin
> agar kedua peran menggunakan data LocalStorage yang sama.
> Keluar dari akun Customer sebelum masuk sebagai Admin,
> atau sebaliknya.

### Pengujian dan Production Build

```bash
npm test
npm run lint
npm run build
```

Untuk menjalankan hasil production build secara lokal:

```bash
npm run preview
```

### Struktur Proyek

```text
KingDeal/
├── docs/                    # Panduan dan checklist pengumpulan
├── frontend/
│   ├── public/              # Foto produk, logo, dan font
│   ├── src/
│   │   ├── assets/          # Aset yang digunakan oleh aplikasi
│   │   ├── components/      # Komponen UI dan layout
│   │   ├── constants/       # Konstanta aplikasi
│   │   ├── data/            # Data contoh dan skema data
│   │   ├── features/        # Modul fitur seperti autentikasi dan katalog
│   │   ├── pages/
│   │   │   ├── customer/    # Halaman pelanggan
│   │   │   └── owner/       # Halaman Admin
│   │   ├── routes/          # Routing dan proteksi halaman
│   │   ├── services/        # Logika harga, pesanan, dan negosiasi
│   │   ├── stores/          # State dan penyimpanan data browser
│   │   ├── styles/          # Styling dan responsivitas
│   │   ├── tests/           # Pengujian otomatis
│   │   └── utils/           # Fungsi bantu
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   └── vercel.json
└── README.md
```

## 7. Pengujian Fungsional

| Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- |
| Buka beranda dan katalog sebagai tamu | Pengunjung dapat menjelajah tanpa login. | Beranda, katalog, dan detail produk dapat dibuka dengan sesi tamu. | Lulus |
| Ajukan penawaran sebagai tamu | Pengunjung diarahkan ke login dengan pilihan produk tersimpan. | Login terbuka dan aplikasi menyimpan produk, varian, serta jumlah penawaran untuk dilanjutkan. | Lulus |
| Ajukan tawaran Gelang Titanium | Tawaran Rp110.000 menghasilkan penawaran balik Rp115.000 per unit. | Fungsi evaluasi menghasilkan status penawaran balik dengan harga Rp115.000 per unit. | Lulus |
| Ubah jumlah pada keranjang | Harga, penghematan, dan total diperbarui dalam batas stok. | Stepper memperbarui ringkasan belanja. Jumlah produk hasil kesepakatan tetap mengikuti tawaran yang diterima. | Lulus |
| Checkout Click and Collect | Pesanan baru tercatat dengan metode Ambil di Toko tanpa ongkir. | Pesanan tersimpan dengan metode pengambilan di toko dan biaya pengiriman Rp0. | Lulus |
| Simulasi pembayaran | QRIS dan Transfer Bank dapat dikonfirmasi, sedangkan pembayaran di toko dicatat Admin. | Status pembayaran diperbarui sesuai metode. Status pesanan tetap mengikuti tahapan konfirmasi toko. | Lulus |
| Kelola pesanan dan stok | Konfirmasi pesanan memperbarui stok satu kali. | Pengujian memverifikasi pencatatan stok dan mencegah pengurangan ganda. | Lulus |
| Navigasi papan ketik | Kontrol dapat diakses menggunakan Tab, Enter, atau Spasi. | Pengujian mencakup navigasi keyboard dan tombol tampilkan kata sandi tanpa mengirim formulir. | Lulus |
| Tampilan mobile | Katalog, keranjang, dan checkout dapat digunakan pada layar sempit. | Tampilan dan kontrol utama diperiksa di browser pada viewport mobile. | Lulus |

Hasil pengujian menggunakan Vitest menunjukkan **252 tes dari 25 berkas pengujian berhasil lulus (100%)**. Pemeriksaan kualitas kode menggunakan ESLint dan proses production build menggunakan Vite juga berhasil diselesaikan.

## 8. Tautan Karya

- **Website** [KingDeal di Vercel](https://king-aksesoris.vercel.app/)
- **Portal Admin** [Login Admin KingDeal](https://king-aksesoris.vercel.app/admin/login)
- **Repository kode sumber** [YoungCC-Team/KingDeal](https://github.com/YoungCC-Team/KingDeal)
- **Video demo (maksimal 3 menit)** [Demo Sistem](https://youtu.be/hKn5DrlRn18)
- **Dokumen ringkasan karya (5 halaman)** `Ringkasan Karya KingDeal.pdf` — [[Ringkasan Karya KingDeal](https://drive.google.com/drive/folders/1jf1jX_sKzteu903KdN9eBnyWHN-gak56?usp=sharing)]

## 9. Akun Demonstrasi untuk Juri

Katalog dapat dibuka tanpa akun. Akun Customer diperlukan untuk menguji penawaran, checkout, dan riwayat pesanan. Akun Admin diperlukan untuk menguji pengelolaan produk, persediaan, pesanan, dan laporan.

Kredensial akun demonstrasi disampaikan melalui kanal pengumpulan resmi atau jalur privat panitia.

## 10. Tim Pengembang

Universitas Islam Negeri Sultan Syarif Kasim Riau

- Aulia Agustina Saputri
- Muftia Sejati Nurid
- Dwi Hartati

## 11. Lisensi dan Atribusi

KingDeal dikembangkan oleh tim YoungCC untuk kompetisi AXIS 2026. Repositori dipublikasikan untuk keperluan penilaian kompetisi. Lisensi untuk kode sumber KingDeal belum dicantumkan di repositori.

### Dependensi pihak ketiga

- **Antarmuka dan navigasi** — [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), [React Router](https://reactrouter.com/), dan [Sonner](https://sonner.emilkowal.ski/).
- **State, formulir, dan validasi** — [Zustand](https://github.com/pmndrs/zustand), [React Hook Form](https://react-hook-form.com/), dan [Zod](https://zod.dev/).
- **Grafik, ikon, dan ekspor laporan** — [Recharts](https://recharts.org/), [Lucide Icons](https://lucide.dev/), [ExcelJS](https://github.com/exceljs/exceljs), [jsPDF](https://github.com/parallax/jsPDF), dan [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable).
- **Pengembangan dan pengujian** — [Vite](https://vite.dev/), [Vitest](https://vitest.dev/), dan [ESLint](https://eslint.org/).

Setiap dependensi mengikuti lisensi paketnya masing-masing. Ikon Lucide React menggunakan lisensi ISC.

### Font dan aset visual

- **Poppins, Bodoni Moda, DM Sans, dan Outfit** menggunakan SIL Open Font License 1.1. Salinan lisensi font lokal tersedia di [`frontend/public/fonts/`](frontend/public/fonts/) dan [`frontend/src/assets/fonts/`](frontend/src/assets/fonts/).
- Foto katalog dan visual editorial yang dibuat dengan AI digunakan sebagai ilustrasi untuk prototipe KingDeal.
- Logo King Aksesoris digunakan sebagai identitas studi kasus.

### Template dokumentasi

Struktur dokumentasi mengikuti [AXIS 2026 Submission Template](https://github.com/axis-competition/submission-template).

---

**AXIS 2026**  
*Where Innovation Meets Web Technology.*
