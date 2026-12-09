# Segoku: Platform Web Pemesanan Katering Siap Pakai

**Segoku** adalah produk sistem web pemesanan katering siap pakai (*white-label*) untuk UMKM katering rumahan maupun kantor. Pemilik usaha katering cukup masuk ke **Admin Panel** untuk mengubah nama brand, nomor WhatsApp, teks Hero, kategori, katalog menu, foto, add-ons, dan jadwal pengantaran tanpa menyentuh kode.

Landing page dirancang dengan pendekatan **Frictionless WhatsApp Commerce (Zero-Login CRM)**: halaman pembeli bersih dari tombol login agar pelanggan langsung memilih paket, menghitung total pax, dan masuk ke WhatsApp, sementara seluruh data transaksi serta kontak pelanggan tetap terekam otomatis di PostgreSQL.

---

## Fitur Utama

### 1. Landing Page Pembeli (`/`, Tanpa Login)
- **Hero & Profil Brand Dinamis:** Judul utama, sub-headline, 3 sorotan promo, trust badges, alamat dapur, jam operasional, dan footer diambil langsung dari PostgreSQL (`GET /api/site-settings`).
- **Katalog Menu & Filter Kategori Dinamis:** Filter kategori otomatis mengikuti data di database (`GET /api/menus`) dengan foto, harga per pax, batas minimal order, dan jumlah opsi add-on.
- **Kalkulator Pesanan Real-Time:** Stepper jumlah porsi (`-5`, `-1`, input manual, `+1`, `+5`), validasi minimal order, add-ons proporsional per pax, dropdown slot jam tiba dinamis, serta ringkasan biaya per pax dan total.
- **Rekap Otomatis + Pesan WhatsApp Ber-Kode Order:** Sebelum membuka WhatsApp, sistem mengirim pesanan ke `POST /api/orders` (dengan hitung ulang harga di server dan rate limiter), menyimpan ke database, lalu menyisipkan `order_code` (contoh: `SGK-20261124-0001`) ke format chat WhatsApp.
- **Zero-Login CRM:** Pembeli hanya mengisi nama/instansi dan nomor WhatsApp aktif (tanpa daftar akun/password), sehingga pemilik usaha tetap membangun database pelanggan secara otomatis.

### 2. Admin Panel Dapur (`/admin/login` & `/admin`)
Diakses melalui rute terpisah (tidak ditautkan di landing page) dan diproteksi sesi cookie `HttpOnly` + password hashing `crypto.scrypt`:
- **Pesanan Masuk:** Fokus utama pada kartu *Perlu Konfirmasi WA Segera*, ringkasan omzet terkonfirmasi dari DB, filter status (`pending`, `confirmed`, `processing`, `completed`, `cancelled`), pencarian kode/nama/WA, catatan internal dapur, dan tombol langsung hubungi pemesan via WhatsApp.
- **Data Pelanggan (CRM):** Agregasi otomatis dari riwayat pesanan berdasarkan nomor WhatsApp (total pesanan, total pax, akumulasi transaksi, tanda pelanggan langganan, dan tombol follow-up WA).
- **Katalog Menu & Add-ons:** CRUD paket menu lengkap dengan unggah foto (JPG/PNG/WebP hingga 3 MB via Multer), toggle aktif/nonaktif, dan modal kelola add-ons per menu.
- **Kategori Menu & Slot Jam Pengantaran:** CRUD kategori dinamis serta pengelolaan daftar jam tiba pengantaran beserta pilihan default.
- **Pengaturan Web, Hero & Keamanan:** Ubah identitas brand, nomor WhatsApp resmi, konten Hero, trust badges, serta ganti kata sandi admin langsung dari antarmuka.

---

## Teknologi yang Digunakan

- **Backend:** Node.js, Express, `pg` (PostgreSQL driver), Multer v2 (upload foto menu), `dotenv`.
- **Database:** PostgreSQL (`db_segoku`) dengan 8 tabel relasional, trigger otomatis `updated_at`, tipe `ENUM` status pesanan, dan `JSONB` untuk trust badges.
- **Frontend:** HTML5 semantik, Tailwind CSS v3 (CDN + konfigurasi palet kuliner di `js/tailwind-config.js`), Vanilla JavaScript modular, font *Plus Jakarta Sans*.
- **Panduan Desain:** Terdokumentasi di [`DESIGN.md`](DESIGN.md) (tema terang kuliner tetap, kontras terverifikasi WCAG AA, focus trap keyboard, dan target sentuh minimal 44px).

---

## Struktur Direktori

```text
Segoku/
├── index.html                 # Landing page pembeli (bebas tombol login)
├── DESIGN.md                  # Arah desain, palet terukur, tipografi, & standar aksesibilitas
├── package.json               # Konfigurasi Node.js & skrip npm
├── .env.example               # Contoh konfigurasi environment & koneksi PostgreSQL
├── assets/
│   └── img/logo.svg           # Logo ikon Segoku (placeholder siap kustomisasi)
├── css/
│   └── style.css              # Focus-visible & touch-target global
├── js/
│   ├── tailwind-config.js     # Token palet kuliner & font Plus Jakarta Sans
│   ├── data.js                # Loader API (/api/site-settings & /api/menus) + fallback
│   ├── calculator.js          # Logika kalkulasi, POST /api/orders, & generator link WA
│   └── app.js                 # Render Hero, kategori, katalog, timeslots, & error state
├── admin/
│   ├── login.html             # Halaman login khusus Admin Panel
│   ├── index.html             # Antarmuka Admin Panel (6 tab kerja + modal aksesibel)
│   └── js/admin.js            # Logika CRUD Admin Panel, CRM, & focus trap keyboard
├── server/
│   ├── index.js               # Entry point Express & static routing
│   ├── db.js                  # PostgreSQL Pool & helper transaksi
│   ├── lib/
│   │   ├── auth.js            # Hash scrypt, cookie sesi HttpOnly, & middleware proteksi
│   │   ├── rateLimit.js       # Sliding-window rate limiter untuk endpoint publik
│   │   └── upload.js          # Konfigurasi Multer untuk unggah foto menu
│   └── routes/
│       ├── public.js          # API publik: site-settings, menus, POST orders
│       └── admin.js           # API admin: login, dashboard, orders, CRM, CRUD master
├── database/
│   ├── schema.sql             # Skema 8 tabel PostgreSQL, index, constraint, & trigger
│   └── seed.sql               # Data awal idempotent (admin dev, settings, kategori, 7 menu, 19 add-ons, 5 timeslots)
└── uploads/
    └── menus/                 # Penyimpanan lokal foto menu yang diunggah dari Admin Panel
```

---

## Skema Database (`db_segoku`)

1. `admins` : Akun pengelola Admin Panel.
2. `site_settings` : Pengaturan tunggal (`id = 1`) untuk brand, WA, alamat, jam operasional, Hero, dan `trust_badges`.
3. `categories` : Kategori menu dinamis (`nasi_box`, `prasmanan`, `snack`, dll.).
4. `menus` : Paket menu utama dengan relasi ke `categories`.
5. `menu_addons` : Opsi pelengkap per paket menu.
6. `delivery_timeslots` : Pilihan jam pengantaran di kalkulator (maksimal 1 default).
7. `orders` : Rekap pesanan masuk dengan `order_code`, kolom `*_snapshot` (menjaga riwayat harga lama), kontak pemesan, dan status `order_status`.
8. `order_addons` : Rincian add-on per pesanan beserta snapshot harganya.

---

## Cara Menjalankan di Lokal

### 1. Siapkan Environment & Dependensi
```bash
cp .env.example .env
npm install
```
Sesuaikan koneksi PostgreSQL di `.env` (`PGDATABASE=db_segoku`, `PGUSER`, `PGHOST`, `PGPASSWORD`, dan `SESSION_SECRET`).

### 2. Buat & Isi Database PostgreSQL
```bash
psql -d postgres -c "CREATE DATABASE db_segoku ENCODING 'UTF8';"
npm run db:schema
npm run db:seed
```

### 3. Jalankan Server
```bash
npm run dev
```

Akses aplikasi di browser:
- **Landing Page Pembeli:** `http://localhost:3000/`
- **Login Admin Panel:** `http://localhost:3000/admin/login`
  - Email dev default: `admin@segoku.id`
  - Password dev default: `segoku123` *(wajib diganti melalui menu Pengaturan Web & Hero sebelum production)*
