// Endpoint Web App Google Apps Script (/exec)
const GAS_WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbyzgyJvZIQbU8iSHBekR_6EbLAjTWYwcb8LHgFQBjxJBF12zyCjAztX3hYo04Yua77xkw/exec';

// State utama aplikasi
const TOTAL_STEPS = 7;
const DRAFT_STORAGE_KEY = 'cv_rank_a_draft_v1';
let currentStep = 1;
let accessDate = new Date();
let draftSaveTimer = null;

let photoBase64 = '';
let photoMimeType = '';
let photoDataUrl = '';
let pdfObjectUrl = '';

let currentFormData = null;
let previousSnapshot = null;
let verifiedAccessToken = '';

// Inisialisasi saat halaman dimuat
document.addEventListener('DOMContentLoaded', () => {
  accessDate = new Date();
  restoreFormDraft();
  refreshAllCharCounts();
  bindAutoSaveListeners();
  showStep(1);
});

// --- VERIFIKASI KODE AKSES AWAL ---
function toggleAccessTokenVisibility() {
  const input = document.getElementById('accessToken');
  const btn = document.getElementById('toggleAccessTokenBtn');
  if (!input || !btn) return;
  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = 'Tutup';
  } else {
    input.type = 'password';
    btn.textContent = 'Lihat';
  }
}

function setVerifyLoading(isLoading) {
  const btn = document.getElementById('btnVerifyAccess');
  const spinner = document.getElementById('verifySpinner');
  const text = document.getElementById('verifyBtnText');
  const input = document.getElementById('accessToken');
  if (!btn) return;
  btn.disabled = isLoading;
  if (input) input.disabled = isLoading;
  if (isLoading) {
    if (spinner) spinner.classList.remove('hidden');
    if (text) text.textContent = 'Memverifikasi Kode Akses...';
  } else {
    if (spinner) spinner.classList.add('hidden');
    if (text) text.textContent = 'Masuk ke Formulir →';
  }
}

function lockBackToAccessGate(msg) {
  verifiedAccessToken = '';
  const gate = document.getElementById('accessGateView');
  const form = document.getElementById('cvForm');
  const preview = document.getElementById('previewView');
  const success = document.getElementById('successView');
  const tokenInput = document.getElementById('accessToken');

  if (form) form.classList.add('hidden');
  if (preview) preview.classList.add('hidden');
  if (success) success.classList.add('hidden');
  if (gate) gate.classList.remove('hidden');
  if (tokenInput) {
    tokenInput.value = '';
    tokenInput.disabled = false;
  }
  if (msg) {
    showError(msg);
  }
}

async function verifyAccessCode(e) {
  if (e) e.preventDefault();
  hideError();

  const tokenInput = document.getElementById('accessToken');
  const code = tokenInput ? tokenInput.value.trim() : '';
  if (!code) {
    showError('Silakan masukkan kode akses LPK / SO terlebih dahulu.');
    return;
  }

  if (!GAS_WEBAPP_URL || GAS_WEBAPP_URL === 'GANTI_DENGAN_URL_EXEC_ANDA') {
    showError('URL Web App Google Apps Script (GAS_WEBAPP_URL) belum dikonfigurasi.');
    return;
  }

  setVerifyLoading(true);
  try {
    const response = await fetch(GAS_WEBAPP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action: 'verifyToken',
        accessToken: code
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: Gagal menghubungi server verifikasi.`);
    }

    const rawText = await response.text();
    let res;
    try {
      res = JSON.parse(rawText);
    } catch (parseErr) {
      throw new Error('Respons server tidak valid. Pastikan Web App GAS sudah di-deploy dengan akses "Anyone".');
    }

    if (!res || res.success !== true || res.verified !== true) {
      verifiedAccessToken = '';
      if (tokenInput) tokenInput.value = '';
      throw new Error((res && res.message) ? res.message : 'Kode akses LPK/SO salah atau tidak valid.');
    }

    verifiedAccessToken = code;
    document.getElementById('accessGateView').classList.add('hidden');
    document.getElementById('cvForm').classList.remove('hidden');
    showStep(currentStep || 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    verifiedAccessToken = '';
    showError(err && err.message ? err.message : 'Verifikasi kode akses gagal. Silakan coba lagi.');
  } finally {
    setVerifyLoading(false);
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const modal = document.getElementById('errorAlert');
    if (modal && !modal.classList.contains('hidden')) {
      hideError();
    }
  }
});

// --- NAVIGASI PER SECTION ---
function showStep(step) {
  currentStep = step;
  document.querySelectorAll('.form-step').forEach(sec => {
    const s = parseInt(sec.dataset.step, 10);
    if (s === step) {
      sec.classList.remove('hidden');
    } else {
      sec.classList.add('hidden');
    }
  });

  const activeSec = document.querySelector(`.form-step[data-step="${step}"]`);
  const title = activeSec ? activeSec.dataset.title : '';
  const pct = Math.round((step / TOTAL_STEPS) * 100);
  document.getElementById('stepTitleLabel').textContent = `Bagian ${step} dari ${TOTAL_STEPS}: ${title}`;
  document.getElementById('stepPercentLabel').textContent = `${pct}%`;
  document.getElementById('stepProgressBar').style.width = `${pct}%`;

  document.querySelectorAll('.step-pill').forEach(pill => {
    const p = parseInt(pill.dataset.pill, 10);
    pill.classList.remove('is-active', 'is-done', 'is-upcoming');
    if (p === step) {
      pill.classList.add('is-active');
      if (window.innerWidth < 640 && typeof pill.scrollIntoView === 'function') {
        pill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    } else if (p < step) {
      pill.classList.add('is-done');
    } else {
      pill.classList.add('is-upcoming');
    }
  });
}

function validateStep(step) {
  hideError();
  if (step === 1 && !photoBase64) {
    const errEl = document.getElementById('photoError');
    errEl.textContent = 'Pas foto wajib diunggah (JPG/PNG).';
    errEl.classList.remove('hidden');
    showError('Silakan unggah pas foto terlebih dahulu (JPG/PNG).');
    return false;
  }

  const sec = document.querySelector(`.form-step[data-step="${step}"]`);
  const fields = sec.querySelectorAll('input, select, textarea');
  for (let i = 0; i < fields.length; i++) {
    const el = fields[i];
    if (!el.disabled && !el.checkValidity()) {
      el.reportValidity();
      return false;
    }
  }

  if (step === 1) {
    const y = document.getElementById('tglLahirTahun').value.trim();
    const m = document.getElementById('tglLahirBulan').value.trim();
    const d = document.getElementById('tglLahirTanggal').value.trim();
    if (!isValidCalendarDate(y, m, d)) {
      showError('Tanggal lahir tidak valid secara kalender (contoh: 31 Februari tidak ada). Periksa kembali Tahun, Bulan, dan Tanggal lahir.');
      document.getElementById('tglLahirTanggal').focus();
      return false;
    }
  }

  if (step === 2) {
    const kelebihanVal = document.getElementById('kelebihan').value.trim();
    const kekuranganVal = document.getElementById('kekurangan').value.trim();
    const motivasiVal = document.getElementById('motivasi').value.trim();

    if (kelebihanVal.length > 100) {
      showError('Kelebihan (長所) maksimal 100 karakter.');
      return false;
    }
    if (kekuranganVal.length > 100) {
      showError('Kekurangan (短所) maksimal 100 karakter.');
      return false;
    }
    if (motivasiVal.length > 200) {
      showError('Motivasi Magang ke Jepang (志望動機) maksimal 200 karakter.');
      return false;
    }
  }

  return true;
}

function updateCharCount(inputId, counterId, maxLen) {
  const input = document.getElementById(inputId);
  const counter = document.getElementById(counterId);
  if (!input || !counter) return;
  const len = input.value.length;
  counter.textContent = `${len} / ${maxLen} karakter`;
  counter.classList.remove('text-slate-500', 'text-amber-600', 'text-red-600');
  if (len >= maxLen) {
    counter.classList.add('text-red-600');
  } else if (len >= Math.floor(maxLen * 0.85)) {
    counter.classList.add('text-amber-600');
  } else {
    counter.classList.add('text-slate-500');
  }
}

function refreshAllCharCounts() {
  updateCharCount('kelebihan', 'kelebihanCount', 100);
  updateCharCount('kekurangan', 'kekuranganCount', 100);
  updateCharCount('motivasi', 'motivasiCount', 200);
}

function nextStep(fromStep) {
  if (!validateStep(fromStep)) return;
  if (fromStep < TOTAL_STEPS) {
    showStep(fromStep + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function prevStep(fromStep) {
  hideError();
  if (fromStep > 1) {
    showStep(fromStep - 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function jumpToStep(targetStep) {
  if (targetStep === currentStep) return;
  if (targetStep > currentStep) {
    for (let s = currentStep; s < targetStep; s++) {
      if (!validateStep(s)) return;
    }
  }
  showStep(targetStep);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Preview, Validasi, & Auto Center-Crop Pas Foto Rasio 3:4 (450x600 px)
function handlePhotoChange(input) {
  const errEl = document.getElementById('photoError');
  errEl.classList.add('hidden');
  const file = input.files[0];
  if (!file) return;

  const validTypes = ['image/jpeg', 'image/png'];
  if (!validTypes.includes(file.type)) {
    errEl.textContent = 'Format harus JPG atau PNG.';
    errEl.classList.remove('hidden');
    input.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const TARGET_W = 450;
      const TARGET_H = 600;
      const targetRatio = TARGET_W / TARGET_H; // 3:4
      const srcRatio = img.width / img.height;

      let sx = 0;
      let sy = 0;
      let sWidth = img.width;
      let sHeight = img.height;

      if (srcRatio > targetRatio) {
        sWidth = img.height * targetRatio;
        sx = (img.width - sWidth) / 2;
      } else if (srcRatio < targetRatio) {
        sHeight = img.width / targetRatio;
        sy = (img.height - sHeight) / 2;
      }

      const canvas = document.createElement('canvas');
      canvas.width = TARGET_W;
      canvas.height = TARGET_H;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, TARGET_W, TARGET_H);
      ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, TARGET_W, TARGET_H);

      const resizedDataUrl = canvas.toDataURL('image/jpeg', 0.85);

      document.getElementById('photoPreviewImg').src = resizedDataUrl;
      document.getElementById('photoPreviewImg').classList.remove('hidden');
      document.getElementById('photoPlaceholder').classList.add('hidden');

      photoMimeType = 'image/jpeg';
      photoDataUrl = resizedDataUrl;
      photoBase64 = resizedDataUrl.split(',')[1];
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// Validasi tanggal lahir sesuai kalender
function isValidCalendarDate(year, month, day) {
  const y = parseInt(year, 10);
  const m = parseInt(month, 10);
  const d = parseInt(day, 10);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return false;

  const today = new Date();
  if (y < 1950 || y > today.getFullYear() || m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }

  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d &&
    dt <= today
  );
}

// Hitung Usia Real-time
function updateUsia() {
  const yRaw = document.getElementById('tglLahirTahun').value.trim();
  const mRaw = document.getElementById('tglLahirBulan').value.trim();
  const dRaw = document.getElementById('tglLahirTanggal').value.trim();
  const preview = document.getElementById('usiaPreview');

  if (!yRaw || !mRaw || !dRaw) {
    preview.value = '-';
    return;
  }

  if (!isValidCalendarDate(yRaw, mRaw, dRaw)) {
    preview.value = 'Tanggal tidak valid';
    return;
  }

  const y = parseInt(yRaw, 10);
  const m = parseInt(mRaw, 10);
  const d = parseInt(dRaw, 10);
  const today = new Date();
  let age = today.getFullYear() - y;
  const md = (today.getMonth() + 1) - m;
  if (md < 0 || (md === 0 && today.getDate() < d)) age--;
  preview.value = age >= 0 ? `${age} Tahun` : '-';
}

// Toggle input kondisional (有 / 無)
function toggleGroup(selectId, targetIds) {
  const isAda = document.getElementById(selectId).value === '有';
  targetIds.forEach(id => {
    const el = document.getElementById(id);
    el.disabled = !isAda;
    if (!isAda) el.value = '';
  });
}

// Default visus 1.0 saat tidak berkacamata
function handleKacamataChange() {
  const isAda = document.getElementById('kacamataAda').value === '有';
  const kanan = document.getElementById('visusKanan');
  const kiri = document.getElementById('visusKiri');
  if (!isAda) {
    kanan.value = '1.0';
    kiri.value = '1.0';
  } else {
    if (kanan.value === '1.0') kanan.value = '';
    if (kiri.value === '1.0') kiri.value = '';
  }
}

// Helper hapus baris & update tombol "+ Tambah Baris"
function removeRow(btn, containerId, btnId, maxRows, rowSelector) {
  const selector = rowSelector || '.dynamic-row';
  btn.closest(selector).remove();
  updateAddButton(containerId, btnId, maxRows, selector);
  scheduleAutoSave();
}

function updateAddButton(containerId, btnId, maxRows, rowSelector) {
  const selector = rowSelector || '.dynamic-row';
  const count = document.querySelectorAll(`#${containerId} ${selector}`).length;
  const btn = document.getElementById(btnId);
  if (count >= maxRows) {
    btn.disabled = true;
    btn.classList.add('opacity-50', 'cursor-not-allowed');
  } else {
    btn.disabled = false;
    btn.classList.remove('opacity-50', 'cursor-not-allowed');
  }
}

// --- 1. BARIS DINAMIS LPK (Maks 2) ---
function addLpkRow() {
  const container = document.getElementById('lpkContainer');
  if (container.children.length >= 2) return;
  const div = document.createElement('div');
  div.className = 'dynamic-row';
  div.innerHTML = `
    <div class="dynamic-row-header">
      <span class="text-xs font-bold text-slate-600">Pelatihan LPK</span>
      <button type="button" onclick="removeRow(this, 'lpkContainer', 'btnAddLpk', 2)" class="btn-remove-row">Hapus</button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
      <div class="col-span-2">
        <label class="field-label-sm">Nama LPK Dasar</label>
        <input type="text" class="form-input lpk-nama" placeholder="LPK Sakura Nusantara" />
      </div>
      <div>
        <label class="field-label-sm">Thn Mulai</label>
        <input type="number" class="form-input lpk-thn-mulai" placeholder="2025" />
      </div>
      <div>
        <label class="field-label-sm">Bln Mulai</label>
        <input type="number" min="1" max="12" class="form-input lpk-bln-mulai" placeholder="1" />
      </div>
      <div>
        <label class="field-label-sm">Thn Selesai</label>
        <input type="number" class="form-input lpk-thn-selesai" placeholder="2025" />
      </div>
      <div>
        <label class="field-label-sm">Bln Selesai</label>
        <input type="number" min="1" max="12" class="form-input lpk-bln-selesai" placeholder="6" />
      </div>
    </div>
  `;
  container.appendChild(div);
  updateAddButton('lpkContainer', 'btnAddLpk', 2);
}

// --- 2. BARIS DINAMIS PENDIDIKAN TAMBAHAN (Maks total 5 termasuk 3 baris wajib SD/SMP/SMA) ---
function addPendidikanRow() {
  const container = document.getElementById('pendidikanContainer');
  if (container.querySelectorAll('.pend-row').length >= 5) return;
  const div = document.createElement('div');
  div.className = 'pend-row dynamic-row';
  div.innerHTML = `
    <div class="dynamic-row-header">
      <span class="text-xs font-bold text-[#005f8f]">Pendidikan Tambahan (D3 / Universitas)</span>
      <button type="button" onclick="removeRow(this, 'pendidikanContainer', 'btnAddPendidikan', 5, '.pend-row')" class="btn-remove-row">Hapus</button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
      <div class="col-span-2 sm:col-span-3">
        <label class="field-label-sm">Nama Universitas / Akademi</label>
        <input type="text" class="form-input pend-sekolah" placeholder="Politeknik Negeri Bandung" />
      </div>
      <div class="col-span-2 sm:col-span-3">
        <label class="field-label-sm">Jenjang</label>
        <select class="form-input pend-jenjang">
          <option value="ディプロマ３(D3)">ディプロマ３(D3)</option>
          <option value="大学(UNIV)">大学(UNIV)</option>
        </select>
      </div>
      <div>
        <label class="field-label-sm">Thn Masuk</label>
        <input type="number" class="form-input pend-thn-masuk" placeholder="2022" />
      </div>
      <div>
        <label class="field-label-sm">Bln Masuk</label>
        <input type="number" min="1" max="12" class="form-input pend-bln-masuk" placeholder="9" />
      </div>
      <div>
        <label class="field-label-sm">Thn Lulus</label>
        <input type="number" class="form-input pend-thn-lulus" placeholder="2025" />
      </div>
      <div>
        <label class="field-label-sm">Bln Lulus</label>
        <input type="number" min="1" max="12" class="form-input pend-bln-lulus" placeholder="8" />
      </div>
      <div class="col-span-2">
        <label class="field-label-sm">Jurusan</label>
        <input type="text" class="form-input pend-jurusan" placeholder="Teknik Mesin" />
      </div>
    </div>
  `;
  container.appendChild(div);
  updateAddButton('pendidikanContainer', 'btnAddPendidikan', 5, '.pend-row');
}

// --- 3. BARIS DINAMIS LISENSI (Maks 2) ---
function addLisensiRow() {
  const container = document.getElementById('lisensiContainer');
  if (container.children.length >= 2) return;
  const div = document.createElement('div');
  div.className = 'dynamic-row';
  div.innerHTML = `
    <div class="dynamic-row-header">
      <span class="text-xs font-bold text-slate-600">Lisensi / Sertifikasi</span>
      <button type="button" onclick="removeRow(this, 'lisensiContainer', 'btnAddLisensi', 2)" class="btn-remove-row">Hapus</button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
      <div class="col-span-2">
        <label class="field-label-sm">Nama Lisensi / Kualifikasi</label>
        <input type="text" class="form-input lis-nama" placeholder="SIM C / JLPT N4 / Sertifikat Las" />
      </div>
      <div>
        <label class="field-label-sm">Tahun</label>
        <input type="number" class="form-input lis-tahun" placeholder="2024" />
      </div>
      <div>
        <label class="field-label-sm">Bulan</label>
        <input type="number" min="1" max="12" class="form-input lis-bulan" placeholder="8" />
      </div>
      <div class="col-span-2">
        <label class="field-label-sm">Keahlian (特技)</label>
        <input type="text" class="form-input lis-keahlian" placeholder="Mengelas SMAW / Membaca gambar teknik" />
      </div>
    </div>
  `;
  container.appendChild(div);
  updateAddButton('lisensiContainer', 'btnAddLisensi', 2);
}

// --- 4. BARIS DINAMIS PEKERJAAN (Maks 5) ---
function addPekerjaanRow() {
  const container = document.getElementById('pekerjaanContainer');
  if (container.children.length >= 5) return;
  const div = document.createElement('div');
  div.className = 'dynamic-row';
  div.innerHTML = `
    <div class="dynamic-row-header">
      <span class="text-xs font-bold text-slate-600">Pengalaman Kerja</span>
      <button type="button" onclick="removeRow(this, 'pekerjaanContainer', 'btnAddPekerjaan', 5)" class="btn-remove-row">Hapus</button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
      <div class="col-span-2 sm:col-span-6">
        <label class="field-label-sm">Nama Perusahaan</label>
        <input type="text" class="form-input krj-perusahaan" placeholder="PT Maju Jaya Manufaktur" />
      </div>
      <div>
        <label class="field-label-sm">Thn Masuk</label>
        <input type="number" class="form-input krj-thn-masuk" placeholder="2021" />
      </div>
      <div>
        <label class="field-label-sm">Bln Masuk</label>
        <input type="number" min="1" max="12" class="form-input krj-bln-masuk" placeholder="8" />
      </div>
      <div>
        <label class="field-label-sm">Thn Keluar</label>
        <input type="number" class="form-input krj-thn-keluar" placeholder="2024" />
      </div>
      <div>
        <label class="field-label-sm">Bln Keluar</label>
        <input type="number" min="1" max="12" class="form-input krj-bln-keluar" placeholder="12" />
      </div>
      <div class="col-span-2">
        <label class="field-label-sm">Rincian Kerja (Spesifik)</label>
        <input type="text" class="form-input krj-rincian" placeholder="Mengoperasikan mesin press & QC visual" />
      </div>
    </div>
  `;
  container.appendChild(div);
  updateAddButton('pekerjaanContainer', 'btnAddPekerjaan', 5);
}

// --- 5. BARIS DINAMIS KELUARGA (Maks 6) ---
function addKeluargaRow() {
  const container = document.getElementById('keluargaContainer');
  if (container.children.length >= 6) return;
  const div = document.createElement('div');
  div.className = 'dynamic-row';
  div.innerHTML = `
    <div class="dynamic-row-header">
      <span class="text-xs font-bold text-slate-600">Anggota Keluarga</span>
      <button type="button" onclick="removeRow(this, 'keluargaContainer', 'btnAddKeluarga', 6)" class="btn-remove-row">Hapus</button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
      <div>
        <label class="field-label-sm">Hubungan</label>
        <select class="form-input kel-hubungan">
          <option value="父 (AYAH)">父 (AYAH)</option>
          <option value="母 (IBU)">母 (IBU)</option>
          <option value="兄 (KAKAK L)">兄 (KAKAK L)</option>
          <option value="姉 (KAKAK P)">姉 (KAKAK P)</option>
          <option value="弟 (ADIK L)">弟 (ADIK L)</option>
          <option value="妹 (ADIK P)">妹 (ADIK P)</option>
          <option value="夫 (SUAMI)">夫 (SUAMI)</option>
          <option value="妻 (ISTRI)">妻 (ISTRI)</option>
          <option value="子 (ANAK)">子 (ANAK)</option>
        </select>
      </div>
      <div class="col-span-1 sm:col-span-2">
        <label class="field-label-sm">Nama</label>
        <input type="text" class="form-input kel-nama" placeholder="Slamet" />
      </div>
      <div>
        <label class="field-label-sm">Usia</label>
        <input type="number" class="form-input kel-usia" placeholder="52" />
      </div>
      <div class="col-span-2 sm:col-span-1">
        <label class="field-label-sm">Pekerjaan</label>
        <input type="text" class="form-input kel-pekerjaan" placeholder="Petani / IRT" />
      </div>
    </div>
  `;
  container.appendChild(div);
  updateAddButton('keluargaContainer', 'btnAddKeluarga', 6);
}

// --- KUMPULKAN PAYLOAD FORMULIR ---
function collectFormData() {
  const alamatRaw = document.getElementById('alamatIndonesia').value.trim();
  const kodePosRaw = document.getElementById('kodePos').value.trim();
  const alamatLengkap = kodePosRaw ? `${alamatRaw}, Kode Pos ${kodePosRaw}` : alamatRaw;

  return {
    accessToken: verifiedAccessToken || document.getElementById('accessToken').value.trim(),
    tglBuatTahun: accessDate.getFullYear(),
    tglBuatBulan: accessDate.getMonth() + 1,
    tglBuatTanggal: accessDate.getDate(),
    pasFotoBase64: photoBase64,
    pasFotoMimeType: photoMimeType,

    namaLengkap: document.getElementById('namaLengkap').value.trim().toUpperCase(),
    namaKatakana: document.getElementById('namaKatakana').value.trim(),
    tglLahirTahun: document.getElementById('tglLahirTahun').value.trim(),
    tglLahirBulan: document.getElementById('tglLahirBulan').value.trim(),
    tglLahirTanggal: document.getElementById('tglLahirTanggal').value.trim(),
    usiaPreview: document.getElementById('usiaPreview').value,
    tempatLahir: document.getElementById('tempatLahir').value.trim(),

    tinggiBadan: document.getElementById('tinggiBadan').value.trim(),
    beratBadan: document.getElementById('beratBadan').value.trim(),
    ukuranSepatu: document.getElementById('ukuranSepatu').value.trim(),
    golonganDarah: document.getElementById('golonganDarah').value,
    merokok: document.getElementById('merokok').value,
    alkohol: document.getElementById('alkohol').value,
    jenisKelamin: document.getElementById('jenisKelamin').value,
    statusPernikahan: document.getElementById('statusPernikahan').value,
    agama: document.getElementById('agama').value,
    pernahKeJepang: document.getElementById('pernahKeJepang').value,

    alamatRaw: alamatRaw,
    kodePos: kodePosRaw,
    alamatIndonesia: alamatLengkap,
    kontakDarurat: document.getElementById('kontakDarurat').value.trim(),
    noTelpPeserta: document.getElementById('noTelpPeserta').value.trim(),

    kelebihan: document.getElementById('kelebihan').value.trim(),
    kekurangan: document.getElementById('kekurangan').value.trim(),
    hobi: document.getElementById('hobi').value.trim(),
    motivasi: document.getElementById('motivasi').value.trim(),

    lpk: Array.from(document.querySelectorAll('#lpkContainer .dynamic-row')).map(r => ({
      nama: r.querySelector('.lpk-nama').value.trim(),
      thnMulai: r.querySelector('.lpk-thn-mulai').value.trim(),
      blnMulai: r.querySelector('.lpk-bln-mulai').value.trim(),
      thnSelesai: r.querySelector('.lpk-thn-selesai').value.trim(),
      blnSelesai: r.querySelector('.lpk-bln-selesai').value.trim()
    })),

    pendidikan: Array.from(document.querySelectorAll('#pendidikanContainer .pend-row')).map(r => ({
      sekolah: r.querySelector('.pend-sekolah').value.trim(),
      jenjang: r.querySelector('.pend-jenjang').value,
      thnMasuk: r.querySelector('.pend-thn-masuk').value.trim(),
      blnMasuk: r.querySelector('.pend-bln-masuk').value.trim(),
      thnLulus: r.querySelector('.pend-thn-lulus').value.trim(),
      blnLulus: r.querySelector('.pend-bln-lulus').value.trim(),
      jurusan: r.querySelector('.pend-jurusan').value.trim()
    })),

    lisensi: Array.from(document.querySelectorAll('#lisensiContainer .dynamic-row')).map(r => ({
      nama: r.querySelector('.lis-nama').value.trim(),
      tahun: r.querySelector('.lis-tahun').value.trim(),
      bulan: r.querySelector('.lis-bulan').value.trim(),
      keahlian: r.querySelector('.lis-keahlian').value.trim()
    })),

    pekerjaan: Array.from(document.querySelectorAll('#pekerjaanContainer .dynamic-row')).map(r => ({
      perusahaan: r.querySelector('.krj-perusahaan').value.trim(),
      thnMasuk: r.querySelector('.krj-thn-masuk').value.trim(),
      blnMasuk: r.querySelector('.krj-bln-masuk').value.trim(),
      thnKeluar: r.querySelector('.krj-thn-keluar').value.trim(),
      blnKeluar: r.querySelector('.krj-bln-keluar').value.trim(),
      rincian: r.querySelector('.krj-rincian').value.trim()
    })),

    keluarga: Array.from(document.querySelectorAll('#keluargaContainer .dynamic-row')).map(r => ({
      hubungan: r.querySelector('.kel-hubungan').value,
      nama: r.querySelector('.kel-nama').value.trim(),
      usia: r.querySelector('.kel-usia').value.trim(),
      pekerjaan: r.querySelector('.kel-pekerjaan').value.trim()
    })),

    pasporAda: document.getElementById('pasporAda').value,
    pasporNo: document.getElementById('pasporNo').value.trim(),
    pasporExp: document.getElementById('pasporExp').value.trim(),
    temanJepangAda: document.getElementById('temanJepangAda').value,
    temanJepangDetail: document.getElementById('temanJepangDetail').value.trim(),
    operasiAda: document.getElementById('operasiAda').value,
    operasiDetail: document.getElementById('operasiDetail').value.trim(),
    kronisAda: document.getElementById('kronisAda').value,
    kronisDetail: document.getElementById('kronisDetail').value.trim(),
    kacamataAda: document.getElementById('kacamataAda').value,
    visusKanan: document.getElementById('visusKanan').value.trim(),
    visusKiri: document.getElementById('visusKiri').value.trim(),
    kriminalAda: document.getElementById('kriminalAda').value,
    kriminalDetail: document.getElementById('kriminalDetail').value.trim()
  };
}

// Escape HTML untuk tampilan preview aman
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- DETEKSI PERUBAHAN SETELAH EDIT DATA ---
function computeDiffs(prev, curr) {
  if (!prev) return { list: [], changedKeys: new Set() };
  const diffs = [];
  const changedKeys = new Set();

  const scalarFields = [
    ['namaLengkap', 'Nama Lengkap'],
    ['namaKatakana', 'Nama Katakana'],
    ['tglLahirTahun', 'Tahun Lahir'],
    ['tglLahirBulan', 'Bulan Lahir'],
    ['tglLahirTanggal', 'Tanggal Lahir'],
    ['tempatLahir', 'Tempat Lahir'],
    ['tinggiBadan', 'Tinggi Badan'],
    ['beratBadan', 'Berat Badan'],
    ['ukuranSepatu', 'Ukuran Sepatu'],
    ['golonganDarah', 'Golongan Darah'],
    ['jenisKelamin', 'Jenis Kelamin'],
    ['merokok', 'Merokok'],
    ['alkohol', 'Alkohol'],
    ['statusPernikahan', 'Status Pernikahan'],
    ['agama', 'Agama'],
    ['pernahKeJepang', 'Pernah ke Jepang'],
    ['alamatRaw', 'Alamat Indonesia'],
    ['kodePos', 'Kode Pos'],
    ['kontakDarurat', 'Kontak Darurat'],
    ['noTelpPeserta', 'No. Telp Peserta'],
    ['kelebihan', 'Kelebihan'],
    ['kekurangan', 'Kekurangan'],
    ['hobi', 'Hobi'],
    ['motivasi', 'Motivasi'],
    ['pasporAda', 'Kepemilikan Paspor'],
    ['pasporNo', 'Nomor Paspor'],
    ['pasporExp', 'Kadaluarsa Paspor'],
    ['temanJepangAda', 'Teman di Jepang'],
    ['temanJepangDetail', 'Detail Teman di Jepang'],
    ['operasiAda', 'Riwayat Operasi'],
    ['operasiDetail', 'Detail Operasi'],
    ['kronisAda', 'Penyakit Kronis'],
    ['kronisDetail', 'Detail Penyakit Kronis'],
    ['kacamataAda', 'Berkacamata'],
    ['visusKanan', 'Visus Kanan'],
    ['visusKiri', 'Visus Kiri'],
    ['kriminalAda', 'Riwayat Kriminal'],
    ['kriminalDetail', 'Detail Kriminal']
  ];

  if (prev.pasFotoBase64 !== curr.pasFotoBase64) {
    diffs.push({ label: 'Pas Foto', oldVal: 'Foto sebelumnya', newVal: 'Foto diperbarui' });
    changedKeys.add('pasFoto');
  }

  scalarFields.forEach(([key, label]) => {
    const oldV = prev[key] || '-';
    const newV = curr[key] || '-';
    if (oldV !== newV) {
      diffs.push({ label, oldVal: oldV, newVal: newV });
      changedKeys.add(key);
    }
  });

  const arrayFields = [
    ['lpk', 'Riwayat LPK', r => r.nama ? `${r.nama} (${r.thnMulai}/${r.blnMulai} - ${r.thnSelesai}/${r.blnSelesai})` : '-'],
    ['pendidikan', 'Pendidikan', r => r.sekolah ? `${r.sekolah} [${r.jenjang}] (${r.thnMasuk}/${r.blnMasuk} - ${r.thnLulus}/${r.blnLulus})${r.jurusan ? ' - ' + r.jurusan : ''}` : '-'],
    ['lisensi', 'Lisensi / Keahlian', r => (r.nama || r.keahlian) ? `${r.nama || '-'} (${r.tahun || '-'}/${r.bulan || '-'}) - ${r.keahlian || '-'}` : '-'],
    ['pekerjaan', 'Pekerjaan', r => r.perusahaan ? `${r.perusahaan} (${r.thnMasuk}/${r.blnMasuk} - ${r.thnKeluar}/${r.blnKeluar}) - ${r.rincian}` : '-'],
    ['keluarga', 'Keluarga', r => r.nama ? `${r.hubungan}: ${r.nama} (${r.usia} thn, ${r.pekerjaan})` : '-']
  ];

  arrayFields.forEach(([key, groupLabel, formatter]) => {
    const oldArr = prev[key] || [];
    const newArr = curr[key] || [];
    const maxLen = Math.max(oldArr.length, newArr.length);
    for (let i = 0; i < maxLen; i++) {
      const o = oldArr[i] ? formatter(oldArr[i]) : '(Tidak ada)';
      const n = newArr[i] ? formatter(newArr[i]) : '(Dihapus)';
      if (JSON.stringify(oldArr[i] || null) !== JSON.stringify(newArr[i] || null)) {
        diffs.push({ label: `${groupLabel} Baris ${i + 1}`, oldVal: o, newVal: n });
        changedKeys.add(`${key}_${i}`);
      }
    }
  });

  return { list: diffs, changedKeys };
}

// --- RENDER PREVIEW DATA YANG DIISI ---
function renderPreviewView(data) {
  const { list: diffs, changedKeys } = computeDiffs(previousSnapshot, data);
  const diffBox = document.getElementById('diffSummaryBox');
  const diffListEl = document.getElementById('diffSummaryList');

  if (previousSnapshot) {
    diffBox.classList.remove('hidden');
    if (diffs.length === 0) {
      diffListEl.innerHTML = '<p class="text-amber-800">Tidak ada perubahan data sejak Anda menekan Edit Data.</p>';
    } else {
      diffListEl.innerHTML = diffs.map(d => `
        <div class="bg-white/80 border border-amber-200 rounded-lg px-2.5 py-1.5 break-words">
          <span class="font-semibold">${escapeHtml(d.label)}:</span>
          <span class="line-through text-red-700 mx-1">${escapeHtml(d.oldVal)}</span>
          <span class="text-slate-500">→</span>
          <span class="font-semibold text-emerald-700 ml-1">${escapeHtml(d.newVal)}</span>
        </div>
      `).join('');
    }
  } else {
    diffBox.classList.add('hidden');
  }

  const badge = (key) => changedKeys.has(key)
    ? '<span class="ml-1.5 inline-block text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded">Diubah</span>'
    : '';

  const rowItem = (label, val, keys = []) => {
    const isChanged = keys.some(k => changedKeys.has(k));
    return `
      <div class="p-2.5 rounded-xl border ${isChanged ? 'bg-amber-50/70 border-amber-300' : 'bg-[#f7fbfe] border-[#d7e7f2]'}">
        <div class="text-xs text-slate-500 font-medium">${escapeHtml(label)} ${isChanged ? '<span class="ml-1 inline-block text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">Diubah</span>' : ''}</div>
        <div class="font-semibold text-[#201e1e] mt-0.5 whitespace-pre-line break-words">${escapeHtml(val || '-')}</div>
      </div>
    `;
  };

  const tglLahir = `${data.tglLahirTahun}-${String(data.tglLahirBulan).padStart(2, '0')}-${String(data.tglLahirTanggal).padStart(2, '0')} (${data.usiaPreview})`;

  const lpkHtml = (data.lpk || []).filter(r => r.nama).map((r, i) =>
    `<li class="p-2.5 rounded-xl border ${changedKeys.has('lpk_' + i) ? 'bg-amber-50 border-amber-300' : 'bg-[#f7fbfe] border-[#d7e7f2]'}">${escapeHtml(r.nama)} (${escapeHtml(r.thnMulai)}/${escapeHtml(r.blnMulai)} - ${escapeHtml(r.thnSelesai)}/${escapeHtml(r.blnSelesai)}) ${badge('lpk_' + i)}</li>`
  ).join('') || '<li class="text-slate-500 italic">無 (Tidak ada)</li>';

  const pendHtml = (data.pendidikan || []).filter(r => r.sekolah).map((r, i) =>
    `<li class="p-2.5 rounded-xl border ${changedKeys.has('pendidikan_' + i) ? 'bg-amber-50 border-amber-300' : 'bg-[#f7fbfe] border-[#d7e7f2]'}">${escapeHtml(r.sekolah)} — ${escapeHtml(r.jenjang)} (${escapeHtml(r.thnMasuk)}/${escapeHtml(r.blnMasuk)} - ${escapeHtml(r.thnLulus)}/${escapeHtml(r.blnLulus)})${r.jurusan ? ' • Jurusan: ' + escapeHtml(r.jurusan) : ''} ${badge('pendidikan_' + i)}</li>`
  ).join('');

  const lisHtml = (data.lisensi || []).filter(r => r.nama || r.keahlian).map((r, i) =>
    `<li class="p-2.5 rounded-xl border ${changedKeys.has('lisensi_' + i) ? 'bg-amber-50 border-amber-300' : 'bg-[#f7fbfe] border-[#d7e7f2]'}">${escapeHtml(r.nama || '無')} (${escapeHtml(r.tahun || '-')}/${escapeHtml(r.bulan || '-')}) — Keahlian: ${escapeHtml(r.keahlian || '-')} ${badge('lisensi_' + i)}</li>`
  ).join('') || '<li class="text-slate-500 italic">無 (Tidak ada)</li>';

  const krjHtml = (data.pekerjaan || []).filter(r => r.perusahaan).map((r, i) =>
    `<li class="p-2.5 rounded-xl border ${changedKeys.has('pekerjaan_' + i) ? 'bg-amber-50 border-amber-300' : 'bg-[#f7fbfe] border-[#d7e7f2]'}">${escapeHtml(r.perusahaan)} (${escapeHtml(r.thnMasuk)}/${escapeHtml(r.blnMasuk)} - ${escapeHtml(r.thnKeluar)}/${escapeHtml(r.blnKeluar)}) — ${escapeHtml(r.rincian || '-')} ${badge('pekerjaan_' + i)}</li>`
  ).join('') || '<li class="text-slate-500 italic">無 (Belum pernah bekerja)</li>';

  const kelHtml = (data.keluarga || []).filter(r => r.nama).map((r, i) =>
    `<li class="p-2.5 rounded-xl border ${changedKeys.has('keluarga_' + i) ? 'bg-amber-50 border-amber-300' : 'bg-[#f7fbfe] border-[#d7e7f2]'}">${escapeHtml(r.hubungan)}: ${escapeHtml(r.nama)} (${escapeHtml(r.usia)} thn, ${escapeHtml(r.pekerjaan || '-')}) ${badge('keluarga_' + i)}</li>`
  ).join('') || '<li class="text-slate-500 italic">無 (Tidak ada)</li>';

  document.getElementById('previewContent').innerHTML = `
    <div>
      <h3 class="preview-heading">1. Data Pribadi & Pas Foto</h3>
      <div class="flex flex-col sm:flex-row gap-4 items-center sm:items-start mb-3">
        <div class="shrink-0 p-2 border rounded-xl ${changedKeys.has('pasFoto') ? 'bg-amber-50 border-amber-300' : 'bg-[#f7fbfe] border-[#d7e7f2]'}">
          <img src="${photoDataUrl}" class="w-24 h-32 object-cover rounded-lg" alt="Pas Foto" />
          ${changedKeys.has('pasFoto') ? '<div class="text-center mt-1"><span class="text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">Diubah</span></div>' : ''}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1 w-full">
          ${rowItem('Nama Lengkap', data.namaLengkap, ['namaLengkap'])}
          ${rowItem('Nama Katakana', data.namaKatakana, ['namaKatakana'])}
          ${rowItem('Tanggal Lahir & Usia', tglLahir, ['tglLahirTahun', 'tglLahirBulan', 'tglLahirTanggal'])}
          ${rowItem('Tempat Lahir', data.tempatLahir, ['tempatLahir'])}
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        ${rowItem('Tinggi / Berat / Sepatu', `${data.tinggiBadan} cm / ${data.beratBadan} kg / ${data.ukuranSepatu} cm`, ['tinggiBadan', 'beratBadan', 'ukuranSepatu'])}
        ${rowItem('Gol. Darah / Kelamin', `${data.golonganDarah} / ${data.jenisKelamin}`, ['golonganDarah', 'jenisKelamin'])}
        ${rowItem('Merokok / Alkohol', `${data.merokok} / ${data.alkohol}`, ['merokok', 'alkohol'])}
        ${rowItem('Status / Agama', `${data.statusPernikahan} / ${data.agama}`, ['statusPernikahan', 'agama'])}
        ${rowItem('Pernah ke Jepang', data.pernahKeJepang, ['pernahKeJepang'])}
        ${rowItem('Kontak Darurat (No. HP)', data.kontakDarurat, ['kontakDarurat'])}
        ${rowItem('No. Telp Peserta', data.noTelpPeserta, ['noTelpPeserta'])}
        <div class="sm:col-span-2 lg:col-span-4">
          ${rowItem('Alamat Lengkap & Kode Pos', data.alamatIndonesia, ['alamatRaw', 'kodePos'])}
        </div>
      </div>
    </div>

    <div>
      <h3 class="preview-heading">2. Profil Diri & LPK</h3>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-2.5">
        ${rowItem('Kelebihan', data.kelebihan, ['kelebihan'])}
        ${rowItem('Kekurangan', data.kekurangan, ['kekurangan'])}
        ${rowItem('Hobi', data.hobi, ['hobi'])}
        ${rowItem('Motivasi', data.motivasi, ['motivasi'])}
      </div>
      <div class="text-xs font-semibold text-slate-600 mb-1.5">Riwayat LPK Dasar:</div>
      <ul class="space-y-1.5 text-xs">${lpkHtml}</ul>
    </div>

    <div>
      <h3 class="preview-heading">3. Riwayat Pendidikan</h3>
      <ul class="space-y-1.5 text-xs">${pendHtml}</ul>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div>
        <h3 class="preview-heading">4. Lisensi / Keahlian</h3>
        <ul class="space-y-1.5 text-xs">${lisHtml}</ul>
      </div>
      <div>
        <h3 class="preview-heading">5. Riwayat Pekerjaan</h3>
        <ul class="space-y-1.5 text-xs">${krjHtml}</ul>
      </div>
    </div>

    <div>
      <h3 class="preview-heading">6. Susunan Keluarga</h3>
      <ul class="space-y-1.5 text-xs">${kelHtml}</ul>
    </div>

    <div>
      <h3 class="preview-heading">7. Informasi Tambahan</h3>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        ${rowItem('Paspor', data.pasporAda === '有' ? `有 — No: ${data.pasporNo || '無'}, Exp: ${data.pasporExp || '無'}` : '無 (Tidak Ada)', ['pasporAda', 'pasporNo', 'pasporExp'])}
        ${rowItem('Teman / Kerabat di Jepang', data.temanJepangAda === '有' ? `有 — ${data.temanJepangDetail || '無'}` : '無 (Tidak Ada)', ['temanJepangAda', 'temanJepangDetail'])}
        ${rowItem('Riwayat Operasi', data.operasiAda === '有' ? `有 — ${data.operasiDetail || '無'}` : '無 (Tidak Pernah)', ['operasiAda', 'operasiDetail'])}
        ${rowItem('Penyakit Kronis', data.kronisAda === '有' ? `有 — ${data.kronisDetail || '無'}` : '無 (Tidak Ada)', ['kronisAda', 'kronisDetail'])}
        ${rowItem('Berkacamata & Visus', `${data.kacamataAda} — Kanan: ${data.kacamataAda === '有' ? (data.visusKanan || '-') : '1.0'}, Kiri: ${data.kacamataAda === '有' ? (data.visusKiri || '-') : '1.0'}`, ['kacamataAda', 'visusKanan', 'visusKiri'])}
        ${rowItem('Riwayat Kriminal', data.kriminalAda === '有' ? `有 — ${data.kriminalDetail || '無'}` : '無 (Tidak Pernah)', ['kriminalAda', 'kriminalDetail'])}
      </div>
    </div>
  `;
}

// --- TAMPILKAN PDF DARI BASE64 ---
function renderPdfResult(res) {
  if (pdfObjectUrl) {
    URL.revokeObjectURL(pdfObjectUrl);
    pdfObjectUrl = '';
  }

  if (res.pdfBase64) {
    const byteChars = atob(res.pdfBase64);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNumbers[i] = byteChars.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'application/pdf' });
    pdfObjectUrl = URL.createObjectURL(blob);

    document.getElementById('pdfPreviewFrame').src = pdfObjectUrl;
    const dlBtn = document.getElementById('downloadPdfBtn');
    dlBtn.href = pdfObjectUrl;
    dlBtn.download = res.pdfName || 'CV.pdf';
  }
}

// --- STEP AKHIR FORM -> MASUK KE HALAMAN PREVIEW DATA ---
function handleSubmit(e) {
  e.preventDefault();
  hideError();

  if (!validateStep(TOTAL_STEPS)) return;
  if (!photoBase64) {
    showError('Silakan unggah pas foto terlebih dahulu pada Bagian 1.');
    jumpToStep(1);
    return;
  }

  currentFormData = collectFormData();
  renderPreviewView(currentFormData);
  document.getElementById('cvForm').classList.add('hidden');
  document.getElementById('previewView').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// --- TOMBOL EDIT DATA DARI HALAMAN PREVIEW ---
function editFromPreview() {
  hideError();
  previousSnapshot = JSON.parse(JSON.stringify(currentFormData));
  document.getElementById('previewView').classList.add('hidden');
  document.getElementById('cvForm').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// --- TOMBOL KIRIM CV FINAL KE BACKEND ---
async function confirmSendCV() {
  hideError();
  if (!currentFormData) return;

  if (!verifiedAccessToken) {
    lockBackToAccessGate('Sesi kode akses belum terverifikasi. Silakan masukkan kode akses LPK / SO terlebih dahulu.');
    return;
  }

  if (!GAS_WEBAPP_URL || GAS_WEBAPP_URL === 'GANTI_DENGAN_URL_EXEC_ANDA') {
    showError('URL Web App Google Apps Script (GAS_WEBAPP_URL) belum dikonfigurasi.');
    return;
  }

  setLoading(true);
  try {
    currentFormData.accessToken = verifiedAccessToken;
    const response = await fetch(GAS_WEBAPP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(currentFormData)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: Gagal menghubungi server.`);
    }

    const rawText = await response.text();
    let res;
    try {
      res = JSON.parse(rawText);
    } catch (parseErr) {
      throw new Error('Respons server tidak valid (bukan JSON). Pastikan Web App GAS sudah di-deploy dengan akses "Anyone / Siapa saja".');
    }

    if (!res || !res.success) {
      const msg = (res && res.message) ? res.message : 'Gagal mengirim data. Silakan coba lagi.';
      if (/kode akses/i.test(msg)) {
        lockBackToAccessGate(msg);
        return;
      }
      throw new Error(msg);
    }

    clearFormDraft();
    document.getElementById('previewView').classList.add('hidden');
    document.getElementById('successMeta').textContent = `File dibuat: ${res.pdfName}`;
    renderPdfResult(res);
    document.getElementById('successView').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    showError(err && err.message ? err.message : 'Gagal mengirim data. Silakan coba lagi.');
  } finally {
    setLoading(false);
  }
}

function setLoading(isLoading) {
  const btnConfirm = document.getElementById('btnConfirmSubmit');
  const btnEdit = document.getElementById('btnEditData');
  const spinner = document.getElementById('loadingSpinner');
  const text = document.getElementById('confirmSubmitBtnText');
  btnConfirm.disabled = isLoading;
  btnEdit.disabled = isLoading;
  if (isLoading) {
    spinner.classList.remove('hidden');
    text.textContent = 'Sedang Memproses & Membuat PDF...';
  } else {
    spinner.classList.add('hidden');
    text.textContent = 'Kirim CV';
  }
}

function showError(msg) {
  const modal = document.getElementById('errorAlert');
  document.getElementById('errorMessage').textContent = msg;
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  const closeBtn = document.getElementById('btnCloseError');
  if (closeBtn) closeBtn.focus();
}

function hideError() {
  const modal = document.getElementById('errorAlert');
  modal.classList.add('hidden');
  document.body.style.overflow = '';
}

function resetConditionalGroups() {
  toggleGroup('pasporAda', ['pasporNo', 'pasporExp']);
  toggleGroup('temanJepangAda', ['temanJepangDetail']);
  toggleGroup('operasiAda', ['operasiDetail']);
  toggleGroup('kronisAda', ['kronisDetail']);
  toggleGroup('kriminalAda', ['kriminalDetail']);
  handleKacamataChange();
}

function resetDynamicContainers() {
  const lpkContainer = document.getElementById('lpkContainer');
  lpkContainer.innerHTML = '';
  addLpkRow();

  const pendRows = document.querySelectorAll('#pendidikanContainer .pend-row');
  for (let i = pendRows.length - 1; i >= 3; i--) {
    pendRows[i].remove();
  }
  updateAddButton('pendidikanContainer', 'btnAddPendidikan', 5, '.pend-row');

  const lisensiContainer = document.getElementById('lisensiContainer');
  lisensiContainer.innerHTML = '';
  addLisensiRow();

  const pekerjaanContainer = document.getElementById('pekerjaanContainer');
  pekerjaanContainer.innerHTML = '';
  addPekerjaanRow();

  const keluargaContainer = document.getElementById('keluargaContainer');
  keluargaContainer.innerHTML = '';
  addKeluargaRow();
}

// --- AUTO-SAVE DRAFT KE LOCALSTORAGE (Tanpa pas foto & accessToken) ---
const DRAFT_SCALAR_IDS = [
  'namaLengkap', 'namaKatakana', 'tglLahirTahun', 'tglLahirBulan', 'tglLahirTanggal',
  'tempatLahir', 'tinggiBadan', 'beratBadan', 'ukuranSepatu', 'golonganDarah',
  'jenisKelamin', 'merokok', 'alkohol', 'statusPernikahan', 'agama', 'pernahKeJepang',
  'alamatIndonesia', 'kodePos', 'kontakDarurat', 'noTelpPeserta',
  'kelebihan', 'kekurangan', 'hobi', 'motivasi',
  'pasporAda', 'pasporNo', 'pasporExp',
  'temanJepangAda', 'temanJepangDetail',
  'operasiAda', 'operasiDetail',
  'kronisAda', 'kronisDetail',
  'kacamataAda', 'visusKanan', 'visusKiri',
  'kriminalAda', 'kriminalDetail'
];

function saveFormDraft() {
  try {
    const scalars = {};
    DRAFT_SCALAR_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) scalars[id] = el.value;
    });

    const draft = {
      scalars: scalars,
      lpk: Array.from(document.querySelectorAll('#lpkContainer .dynamic-row')).map(r => ({
        nama: r.querySelector('.lpk-nama').value,
        thnMulai: r.querySelector('.lpk-thn-mulai').value,
        blnMulai: r.querySelector('.lpk-bln-mulai').value,
        thnSelesai: r.querySelector('.lpk-thn-selesai').value,
        blnSelesai: r.querySelector('.lpk-bln-selesai').value
      })),
      pendidikan: Array.from(document.querySelectorAll('#pendidikanContainer .pend-row')).map(r => ({
        sekolah: r.querySelector('.pend-sekolah').value,
        jenjang: r.querySelector('.pend-jenjang').value,
        thnMasuk: r.querySelector('.pend-thn-masuk').value,
        blnMasuk: r.querySelector('.pend-bln-masuk').value,
        thnLulus: r.querySelector('.pend-thn-lulus').value,
        blnLulus: r.querySelector('.pend-bln-lulus').value,
        jurusan: r.querySelector('.pend-jurusan').value
      })),
      lisensi: Array.from(document.querySelectorAll('#lisensiContainer .dynamic-row')).map(r => ({
        nama: r.querySelector('.lis-nama').value,
        tahun: r.querySelector('.lis-tahun').value,
        bulan: r.querySelector('.lis-bulan').value,
        keahlian: r.querySelector('.lis-keahlian').value
      })),
      pekerjaan: Array.from(document.querySelectorAll('#pekerjaanContainer .dynamic-row')).map(r => ({
        perusahaan: r.querySelector('.krj-perusahaan').value,
        thnMasuk: r.querySelector('.krj-thn-masuk').value,
        blnMasuk: r.querySelector('.krj-bln-masuk').value,
        thnKeluar: r.querySelector('.krj-thn-keluar').value,
        blnKeluar: r.querySelector('.krj-bln-keluar').value,
        rincian: r.querySelector('.krj-rincian').value
      })),
      keluarga: Array.from(document.querySelectorAll('#keluargaContainer .dynamic-row')).map(r => ({
        hubungan: r.querySelector('.kel-hubungan').value,
        nama: r.querySelector('.kel-nama').value,
        usia: r.querySelector('.kel-usia').value,
        pekerjaan: r.querySelector('.kel-pekerjaan').value
      }))
    };

    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch (err) {
    // Abaikan jika storage tidak tersedia atau penuh
  }
}

function scheduleAutoSave() {
  if (draftSaveTimer) clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(saveFormDraft, 250);
}

function clearFormDraft() {
  if (draftSaveTimer) {
    clearTimeout(draftSaveTimer);
    draftSaveTimer = null;
  }
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch (err) {
    // Abaikan jika storage tidak tersedia
  }
}

function bindAutoSaveListeners() {
  const form = document.getElementById('cvForm');
  if (!form) return;
  form.addEventListener('input', (e) => {
    if (e.target && (e.target.id === 'pasFoto' || e.target.id === 'accessToken')) return;
    scheduleAutoSave();
  });
  form.addEventListener('change', (e) => {
    if (e.target && (e.target.id === 'pasFoto' || e.target.id === 'accessToken')) return;
    saveFormDraft();
  });
}

function restoreArrayRows(containerId, rowSelector, items, addFn, maxRows, fillRowFn) {
  const list = Array.isArray(items) && items.length > 0 ? items : [{}];
  const container = document.getElementById(containerId);
  if (containerId !== 'pendidikanContainer') {
    container.innerHTML = '';
    for (let i = 0; i < Math.min(list.length, maxRows); i++) {
      addFn();
    }
  } else {
    const existing = container.querySelectorAll(rowSelector);
    for (let i = existing.length - 1; i >= 3; i--) {
      existing[i].remove();
    }
    const targetCount = Math.min(Math.max(list.length, 3), maxRows);
    for (let i = 3; i < targetCount; i++) {
      addFn();
    }
  }

  const rows = container.querySelectorAll(rowSelector);
  rows.forEach((row, idx) => {
    if (list[idx]) fillRowFn(row, list[idx]);
  });
}

function restoreFormDraft() {
  resetDynamicContainers();

  let draft = null;
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) draft = JSON.parse(raw);
  } catch (err) {
    draft = null;
  }

  if (!draft || typeof draft !== 'object') {
    resetConditionalGroups();
    updateUsia();
    return;
  }

  if (draft.scalars && typeof draft.scalars === 'object') {
    DRAFT_SCALAR_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el && draft.scalars[id] !== undefined) {
        el.value = draft.scalars[id];
      }
    });
  }

  restoreArrayRows('lpkContainer', '.dynamic-row', draft.lpk, addLpkRow, 2, (r, item) => {
    r.querySelector('.lpk-nama').value = item.nama || '';
    r.querySelector('.lpk-thn-mulai').value = item.thnMulai || '';
    r.querySelector('.lpk-bln-mulai').value = item.blnMulai || '';
    r.querySelector('.lpk-thn-selesai').value = item.thnSelesai || '';
    r.querySelector('.lpk-bln-selesai').value = item.blnSelesai || '';
  });

  restoreArrayRows('pendidikanContainer', '.pend-row', draft.pendidikan, addPendidikanRow, 5, (r, item) => {
    r.querySelector('.pend-sekolah').value = item.sekolah || '';
    if (item.jenjang) r.querySelector('.pend-jenjang').value = item.jenjang;
    r.querySelector('.pend-thn-masuk').value = item.thnMasuk || '';
    r.querySelector('.pend-bln-masuk').value = item.blnMasuk || '';
    r.querySelector('.pend-thn-lulus').value = item.thnLulus || '';
    r.querySelector('.pend-bln-lulus').value = item.blnLulus || '';
    r.querySelector('.pend-jurusan').value = item.jurusan || '';
  });
  updateAddButton('pendidikanContainer', 'btnAddPendidikan', 5, '.pend-row');

  restoreArrayRows('lisensiContainer', '.dynamic-row', draft.lisensi, addLisensiRow, 2, (r, item) => {
    r.querySelector('.lis-nama').value = item.nama || '';
    r.querySelector('.lis-tahun').value = item.tahun || '';
    r.querySelector('.lis-bulan').value = item.bulan || '';
    r.querySelector('.lis-keahlian').value = item.keahlian || '';
  });

  restoreArrayRows('pekerjaanContainer', '.dynamic-row', draft.pekerjaan, addPekerjaanRow, 5, (r, item) => {
    r.querySelector('.krj-perusahaan').value = item.perusahaan || '';
    r.querySelector('.krj-thn-masuk').value = item.thnMasuk || '';
    r.querySelector('.krj-bln-masuk').value = item.blnMasuk || '';
    r.querySelector('.krj-thn-keluar').value = item.thnKeluar || '';
    r.querySelector('.krj-bln-keluar').value = item.blnKeluar || '';
    r.querySelector('.krj-rincian').value = item.rincian || '';
  });

  restoreArrayRows('keluargaContainer', '.dynamic-row', draft.keluarga, addKeluargaRow, 6, (r, item) => {
    if (item.hubungan) r.querySelector('.kel-hubungan').value = item.hubungan;
    r.querySelector('.kel-nama').value = item.nama || '';
    r.querySelector('.kel-usia').value = item.usia || '';
    r.querySelector('.kel-pekerjaan').value = item.pekerjaan || '';
  });

  resetConditionalGroups();
  updateUsia();
  refreshAllCharCounts();
}

function resetFormPage() {
  if (pdfObjectUrl) {
    URL.revokeObjectURL(pdfObjectUrl);
    pdfObjectUrl = '';
  }
  accessDate = new Date();
  currentFormData = null;
  previousSnapshot = null;
  document.getElementById('pdfPreviewFrame').src = '';
  document.getElementById('cvForm').reset();
  resetDynamicContainers();
  resetConditionalGroups();
  photoBase64 = '';
  photoMimeType = '';
  photoDataUrl = '';
  document.getElementById('pasFoto').value = '';
  document.getElementById('photoError').classList.add('hidden');
  document.getElementById('photoPreviewImg').src = '';
  document.getElementById('photoPreviewImg').classList.add('hidden');
  document.getElementById('photoPlaceholder').classList.remove('hidden');
  document.getElementById('usiaPreview').value = '-';
  refreshAllCharCounts();
  clearFormDraft();
  document.getElementById('successView').classList.add('hidden');
  document.getElementById('previewView').classList.add('hidden');
  if (verifiedAccessToken) {
    document.getElementById('accessGateView').classList.add('hidden');
    document.getElementById('cvForm').classList.remove('hidden');
    showStep(1);
  } else {
    document.getElementById('cvForm').classList.add('hidden');
    document.getElementById('accessGateView').classList.remove('hidden');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
