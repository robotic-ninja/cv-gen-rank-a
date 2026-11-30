# cv-gen-rank-a

Aplikasi Web Formulir CV Pemagangan Jepang (Standar Rank-A Indonesia) dengan arsitektur terpisah:
- **Frontend (GitHub Pages):** `index.html`, `styles.css`, `app.js`, dan `logo_a.png`
- **Backend API (Google Apps Script):** `Code.gs` (`doPost` endpoint untuk menyimpan data ke Google Sheets, mengisi template CV, menyisipkan pas foto, dan mengekspor PDF A4)

## Struktur File
- `index.html` — Struktur halaman formulir 7 langkah, preview data, diff tracker, pop-up error modal, dan preview/download PDF.
- `styles.css` — Styling khusus, palet warna sesuai `logo_a.png` (`#0094d9` & `#201e1e`), layout responsif mobile, dan animasi modal/step.
- `app.js` — Logika navigasi 7-step, validasi form, auto-resize pas foto, baris dinamis, diff tracker, komunikasi `fetch` ke GAS `doPost`, serta render PDF base64.
- `logo_a.png` — Logo resmi Rank-A Indonesia.
- `Code.gs` — Script backend Google Apps Script (di-deploy terpisah sebagai Web App GAS).

---

## Changelog

### Beta V.1.0.3 (2026-11-30)
- **Pop-up Error Modal:** Mengubah notifikasi error inline menjadi pop-up modal di tengah layar lengkap dengan tombol tutup, klik backdrop, dan dukungan tombol `Escape`.
- **Catatan Pengisian Form:** Menambahkan kotak catatan/panduan di bagian **Riwayat Pendidikan**, **Lisensi / Kualifikasi**, **Riwayat Pekerjaan**, dan **Susunan Keluarga** sesuai fungsi penambahan baris masing-masing.
- **Rata Tengah Sel Template (`Code.gs`):** Menyeragamkan seluruh sel item CV pada `isiSelTemplate` agar rata tengah horizontal (`center`) dan vertikal (`middle`).
- **Ekspor PDF Margin 0 (`Code.gs`):** Mengatur margin PDF (`top_margin`, `bottom_margin`, `left_margin`, `right_margin`) menjadi `0`, meminimalkan padding pas foto pada `A4:A14`, serta mempertahankan area print `A1:R56` dengan `scale=4` dan perataan tengah-tengah agar minim ruang kosong.
- **Dokumentasi:** Menambahkan rincian proyek dan changelog di `README.md`, serta memperbarui badge versi ke `Beta V.1.0.3`.

### Beta V.1.0.2 (2026-11-30)
- Memperbarui label versi pada header menjadi `Beta V.1.0.2`.

### V.1.0.1 — Pemisahan Struktur & Redesign UI (2026-11-30)
- Memisahkan `styles.css` dan `app.js` dari `index.html` untuk memudahkan pengembangan.
- Menambahkan `logo_a.png` pada header dan favicon serta menyusun ulang tampilan UI dengan palet warna logo (`#0094d9` & `#201e1e`) yang responsif untuk mobile.
- Menyesuaikan mapping area `日本での知り合い` baris 2 pada `B55:H55` agar selaras dengan `D54:H54` dan default bernilai `無` (`Code.gs`).

### V.1.0.0 — Decoupled GitHub Pages + GAS API (2026-11-30)
- Menambahkan endpoint `doPost(e)` pada `Code.gs` dengan `try/catch` dan response JSON (`ContentService`).
- Mengubah `confirmSendCV()` di `index.html` dari `google.script.run` menjadi `fetch` POST (`text/plain;charset=utf-8`) agar bebas dari konflik multi-akun Google.
- Menyediakan form 7 langkah, preview data sebelum kirim, diff tracker setelah edit, auto-resize pas foto, serta preview/download PDF base64.
