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
