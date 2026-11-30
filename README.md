# cv-gen-rank-a

Aplikasi Web Formulir CV Pemagangan Jepang (Standar Rank-A Indonesia) dengan arsitektur terpisah:
- **Frontend (GitHub Pages):** `index.html`, `styles.css`, `app.js`, dan `logo_a.png`
- **Backend API (Google Apps Script):** `Code.gs` (`doPost` endpoint untuk validasi, penyimpanan ke Google Sheets, pengisian template CV, penyisipan pas foto, dan ekspor PDF A4)

## Struktur File
- `index.html` — Struktur halaman formulir 7 langkah, input kode akses LPK/SO, preview data, diff tracker, pop-up error modal, serta preview/download PDF.
- `styles.css` — Styling khusus, palet warna sesuai `logo_a.png` (`#0094d9` & `#201e1e`), layout responsif mobile, dan animasi modal/step.
- `app.js` — Logika navigasi 7-step, validasi tanggal kalender, auto center-crop pas foto rasio 3:4 (`450x600`), auto-save draft (`localStorage`), baris dinamis, diff tracker, komunikasi `fetch` ke GAS `doPost`, serta render PDF base64.
- `logo_a.png` — Logo resmi Rank-A Indonesia (PNG transparan).
- `Code.gs` — Script backend Google Apps Script (di-deploy terpisah sebagai Web App GAS).

---

## Panduan Konfigurasi & Deploy

### 1. Konfigurasi `ScriptProperties` di Google Apps Script
ID spreadsheet, folder Drive, dan kode akses **tidak** lagi ditulis langsung di `Code.gs`. Sebelum melakukan deploy:
1. Buka project Google Apps Script Anda, lalu salin seluruh isi `Code.gs`.
2. Masuk ke **Project Settings** (ikon roda gigi) → **Script Properties** → **Add script property**.
3. Tambahkan 4 properti wajib berikut:
   - `SPREADSHEET_DB_ID` — ID Google Spreadsheet untuk database (`Database_Kandidat`).
   - `TEMPLATE_ID` — ID Google Sheets template CV (pastikan sudah berformat Google Sheets, bukan `.xlsx`).
   - `FOLDER_OUTPUT_ID` — ID folder Google Drive tujuan penyimpanan salinan Sheets dan PDF kandidat.
   - `ACCESS_TOKEN` — Kode akses rahasia LPK/SO yang harus dimasukkan kandidat pada formulir sebelum mengirim CV.

### 2. Pengaturan Alignment di Template Google Sheets
Untuk menjaga kecepatan eksekusi Google Apps Script saat banyak kandidat mengakses bersamaan, `Code.gs` hanya menulis nilai sel (termasuk batch write pada rentang `Q4:Q14`) tanpa memanggil pengaturan formatting per sel berulang kali. Pastikan **rata tengah horizontal/vertikal, jenis/ukuran font, wrap text, dan border** sudah diatur langsung pada file **Template Google Sheets** (`TEMPLATE_ID`).

### 3. Deploy Web App Google Apps Script & Hubungkan ke Frontend
1. Di editor Google Apps Script, klik **Deploy > New deployment** (atau **Manage deployments > Edit > Version: New version**).
2. Pilih **Type: Web app**:
   - **Execute as:** `Me` (akun pemilik Spreadsheet & Drive)
   - **Who has access:** `Anyone`
3. Salin URL Web App yang berakhiran `/exec`, lalu pastikan `GAS_WEBAPP_URL` di `app.js` sudah mengarah ke URL `/exec` tersebut.
4. Uji endpoint health-check dengan membuka URL `/exec` di browser; responsnya harus berupa JSON `{"status":"ok","service":"cv-gen-rank-a"}`.

### 4. Catatan Produksi (Tailwind CSS)
Saat ini `index.html` masih menggunakan `https://cdn.tailwindcss.com` untuk kemudahan pengembangan dan GitHub Pages statis. Sebelum masuk tahap produksi penuh dengan trafik tinggi, disarankan untuk **mem-build Tailwind CSS secara lokal** (menggunakan Tailwind CLI / PostCSS) menjadi file CSS statis agar ukuran bundle lebih kecil, tidak bergantung pada CDN runtime, dan bebas peringatan produksi di console browser.

---

## Changelog

### Beta V.1.0.3 — Security, Performance & Reliability Refactoring (2026-11-30)
- **Gerbang Kode Akses Awal (`Code.gs`, `index.html`, `app.js`):** Menambahkan layar verifikasi `#accessGateView` sebelum pengisian data pribadi. Frontend memverifikasi kode ke endpoint `verifyToken` di `doPost(e)`; jika kode salah/kosong, akses ke formulir ditolak dan pengguna tetap dikembalikan ke layar verifikasi.
- **Batas Karakter Profil & Motivasi (`index.html`, `app.js`, `Code.gs`):** Menambahkan batas maksimal **100 karakter** untuk **Kelebihan (長所)** dan **Kekurangan (短所)** serta **200 karakter** untuk **Motivasi (志望動機)** lengkap dengan penghitung karakter real-time, catatan panduan, dan validasi server-side.
- **Margin PDF `0.5 cm` (`Code.gs`):** Mengatur `top_margin`, `bottom_margin`, `left_margin`, dan `right_margin` pada `eksporAreaKePDF` menjadi `0.2` inci (~`0.5 cm`) dengan `scale=4` pada rentang `A1:R56`.
- **Keamanan Backend (`Code.gs`):** Memindahkan `SPREADSHEET_DB_ID`, `TEMPLATE_ID`, dan `FOLDER_OUTPUT_ID` ke `PropertiesService.getScriptProperties()`; menambahkan validasi `ACCESS_TOKEN`, rate limiting via `CacheService`, validasi field wajib + kalender di server, serta sanitasi `sanitizeSheetValue()` untuk mencegah Formula Injection.
- **Optimasi Performa (`Code.gs`):** Membatasi `LockService.getScriptLock()` hanya pada blok `simpanKeDatabase()`, menggunakan batch `setValues()` untuk `Q4:Q14`, menghapus pemanggilan alignment per sel berulang, mengubah `doGet()` menjadi JSON health-check, dan menghapus `pdfUrl` Google Drive dari response frontend.
- **Perbaikan Frontend (`app.js` & `index.html`):** Menambahkan auto center-crop pas foto rasio 3:4 (`450x600`), validasi tanggal lahir kalender (`isValidCalendarDate`), fitur auto-save/restore draft via `localStorage`, perbaikan total `resetFormPage()`, serta menghapus tombol `openDrivePdfBtn`.
- **UI & PDF (Awal Beta V.1.0.3):** Menambahkan pop-up error modal (`#errorAlert`), catatan panduan pada Pendidikan, Lisensi, Pekerjaan, dan Keluarga, serta badge versi `Beta V.1.0.3`.

### Beta V.1.0.2 (2026-11-30)
- Memperbarui label versi pada header menjadi `Beta V.1.0.2`.

### V.1.0.1 — Pemisahan Struktur & Redesign UI (2026-11-30)
- Memisahkan `styles.css` dan `app.js` dari `index.html`.
- Menambahkan `logo_a.png` pada header dan favicon serta menyusun ulang tampilan UI dengan palet warna logo (`#0094d9` & `#201e1e`) yang responsif untuk mobile.
- Menyesuaikan mapping area `日本での知り合い` baris 2 pada `B55:H55` agar selaras dengan `D54:H54` dan default bernilai `無` (`Code.gs`).

### V.1.0.0 — Decoupled GitHub Pages + GAS API (2026-11-30)
- Menambahkan endpoint `doPost(e)` pada `Code.gs` dengan `try/catch` dan response JSON (`ContentService`).
- Mengubah `confirmSendCV()` dari `google.script.run` menjadi `fetch` POST (`text/plain;charset=utf-8`) agar bebas dari konflik multi-akun Google.
- Menyediakan form 7 langkah, preview data sebelum kirim, diff tracker setelah edit, auto-resize pas foto, serta preview/download PDF base64.
