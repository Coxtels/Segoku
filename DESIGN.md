# DESIGN.md: Segoku Catering

## Identity & Audience
- **Product:** Segoku Catering (landing page pemesanan cepat via WhatsApp + panel admin dapur).
- **Audience:** Koordinator rapat kantor, panitia arisan/hajatan (landing page), dan pemilik/staf dapur katering (admin panel).
- **Voice:** Jujur, ringkas, langsung ke rincian menu, harga per pax, dan jadwal tiba.
- **Design Read:** Reading this as: culinary order landing page and kitchen operations admin for Indonesian office and family catering buyers, in a warm kitchen-editorial visual language, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Dials
- **ENERGY:** 2 (hangat dan meyakinkan tanpa ornamen mencolok)
- **RHYTHM:** 2 (konsisten dengan pemecahan komposisi pada katalog, kalkulator 2 kolom, dan fokus pesanan mendesak di admin)
- **MOTION:** 1 (transisi warna hover, fokus, dan buka/tutup drawer saja; tanpa animasi berulang)

## Theme Decision (R-21)
- **Fixed Light Culinary Theme:** Segoku memakai tema terang hangat (`#fcfbf7`) secara sengaja tanpa dark mode. Foto masakan nusantara terlihat paling segar dan menggugah selera di atas latar kertas hangat cerah, sedangkan panel admin dapur sering dibuka di ruangan terang/dapur.

## Color Palette (R-29)
- **Core Neutrals:**
  - Surface: `#fcfbf7` (warm parchment, lebih ramah untuk fotografi makanan dibanding putih klinis)
  - Card: `#ffffff`
  - Primary Ink: `#1c1917` (kontras `16.89:1` terhadap `#fcfbf7`)
  - Secondary Ink: `#57534e` (kontras `7.37:1` terhadap `#fcfbf7`)
  - Subtle Structural Divider: `#e7e3da` (khusus pemisah kartu non-interaktif)
  - Interactive Control Border: `#8a8279` (kontras `3.78:1` di atas `#ffffff`, memenuhi WCAG 1.4.11 `>= 3.0:1` untuk input, select, dan tombol sekunder)
- **Primary Brand Color:** Terracotta Amber `#b45309` (`brand-700`, kontras teks putih `5.02:1`), hover `#92400e` (`7.09:1`), tint `#fffbeb` / `#fef3c7` (merepresentasikan warna rempah & masakan nusantara).
- **Single Action Accent:** WhatsApp Emerald `#047857` (`5.48:1`), dipakai khusus pada tombol aksi pengiriman atau tindak lanjut ke WhatsApp.

## Typography (R-06)
- **Typeface:** `Plus Jakarta Sans` (karakter ramah, geometris bersih, dan memiliki keterbacaan angka Rupiah yang tegas pada kalkulator harga).
- **Scale:** Hirarki berat (`font-extrabold` untuk judul & harga total, `font-bold` untuk label kontrol, `font-medium`/`regular` untuk deskripsi).

## Layout, Elevation & Interactive Decisions (R-12, R-31)
- **Landing Page tanpa tombol Login:** Sengaja memakai pola Guest Checkout (Zero-Login CRM) agar pembeli langsung menghitung dan memesan via WhatsApp tanpa hambatan pendaftaran akun.
- **Elevation:** Sebagian besar kartu duduk rata (`border`) agar tenang; hanya kartu ringkasan kalkulator (`shadow-md`) dan dialog modal (`shadow-xl`) yang diberi bayangan untuk menandai lapisan aktif.
- **Admin Focal Point:** Pada halaman Pesanan Masuk, kartu **Menunggu Konfirmasi** diberi bobot visual paling dominan karena merupakan tindakan paling mendesak bagi pengelola dapur setiap hari.
- **Accessibility:** Fokus keyboard (`:focus-visible` 2px `#b45309`), target sentuh minimal `44px`, focus trap + pengembalian fokus pada semua modal/drawer, serta dialog konfirmasi internal menggantikan `window.confirm()`.
