// Pembantu kecil untuk semua halaman, yaitu mengambil elemen, mengamankan teks, menunggu, membaca warna tema, dan mengecek tema terang.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const isLight = () => document.documentElement.dataset.theme === 'light';

// Mengambil warna untuk sebuah status kualitas udara, atau warna redup kalau alat sedang mati.
function statusColor(key) {
  const m = window.CFG?.statuses?.[key];
  return m ? (isLight() ? m.text_light : m.color) : cssVar('--muted-2');
}

// Zona waktu WIB beserta selisihnya dari UTC untuk semua tampilan waktu.
const WIB_TZ = 'Asia/Jakarta';
const WIB_OFFSET = '+07:00';
const WIB_OFFSET_MS = 7 * 3_600_000;

// Menghasilkan tanggal dan jam WIB dalam bentuk isian tanggal di formulir.
const wibLocal = (ms = Date.now()) => new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 16);
// Menulis tanggal atau jam dalam format Indonesia dan zona WIB.
const fmtWib = (iso, opts) => new Date(iso).toLocaleString('id-ID', { timeZone: WIB_TZ, hour12: false, ...opts });
// Menulis jam, menit, dan detik dalam WIB.
const fmtTime = iso => fmtWib(iso, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
// Menulis tanggal lengkap beserta jam dalam WIB.
const fmtDateTime = iso => fmtWib(iso, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB';

// Menulis sudah berapa lama sesuatu terjadi, misalnya tiga menit lalu.
function fmtAge(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} detik lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
}

// Menulis angka dalam format Indonesia, atau tanda strip kalau datanya kosong.
function fmtNum(v, digits = 0, minDigits = digits) {
  return v == null ? '—' : Number(v).toLocaleString('id-ID', { minimumFractionDigits: minDigits, maximumFractionDigits: digits });
}

// Penjelasan satu kalimat untuk satuan yang tampil di halaman.
const UNIT_TIPS = {
  ppb: 'ppb (parts per billion, bagian per miliar) adalah banyaknya molekul gas dalam satu miliar molekul udara; 1.000 ppb = 1 ppm.',
  ugm3: 'µg/m³ adalah banyaknya mikrogram partikel debu dalam satu meter kubik udara.',
};
// Membuat ikon (i) kecil yang menampilkan penjelasan satuan saat diarahkan, difokuskan, atau disentuh.
const unitInfo = key => `<span class="unit-info" tabindex="0" role="note" aria-label="${esc(UNIT_TIPS[key])}" data-tip="${esc(UNIT_TIPS[key])}">i</span>`;
// Memberi keterangan dan ikon (i) pada setiap label satuan bertanda data-unit di halaman.
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-unit]').forEach(el => {
    const key = el.dataset.unit;
    if (!UNIT_TIPS[key]) return;
    el.title = UNIT_TIPS[key];
    el.insertAdjacentHTML('afterend', unitInfo(key));
  });
});
// Membuka atau menutup penjelasan satuan saat ikon (i) disentuh, tanpa ikut membuka tautan kartu di sekitarnya.
document.addEventListener('click', e => {
  const tip = e.target.closest?.('.unit-info');
  document.querySelectorAll('.unit-info.open').forEach(el => { if (el !== tip) el.classList.remove('open'); });
  if (!tip) return;
  e.preventDefault();
  tip.classList.toggle('open');
});

// Batas panjang isian yang dikirim server, kosong sampai berhasil dimuat.
const limits = { password_min: null, password_max: null, email_max: null, text_max: null };
// Menyimpan batas panjang isian dari server lalu memasangnya ke kotak isian di halaman.
function setLimits(json) {
  for (const key of Object.keys(limits)) {
    const n = json?.[key];
    if (Number.isInteger(n) && n > 0) limits[key] = n;
  }
  const apply = () => {
    document.querySelectorAll('[data-minlength]').forEach(el => {
      const n = limits[`${el.dataset.minlength}_min`];
      if (n) el.minLength = n;
    });
    document.querySelectorAll('[data-maxlength]').forEach(el => {
      const n = limits[`${el.dataset.maxlength}_max`];
      if (n) el.maxLength = n;
    });
    if (limits.password_min) document.querySelectorAll('[data-password-hint]').forEach(el => {
      el.textContent = `Minimal ${limits.password_min} karakter.`;
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
}
// Memeriksa panjang password baru dan mengembalikan pesan kesalahan, atau null kalau sudah sesuai.
function passwordError(pw) {
  const { password_min: min, password_max: max } = limits;
  if (min && pw.length < min) return `Password baru minimal ${min} karakter.`;
  if (max && pw.length > max) return `Password baru maksimal ${max} karakter.`;
  return null;
}

// Mengatur tema terang dan gelap beserta tombol penggantinya, lalu memberi tahu grafik saat tema berganti.
const onThemeChange = (() => {
  const KEY = 'epen-theme';
  const root = document.documentElement;
  const listeners = [];
  const MOON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"/></svg>`;
  const SUN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  root.dataset.theme = saved === 'dark' ? 'dark' : 'light';

  // Mengganti ikon dan keterangan tombol tema sesuai tema yang sedang aktif.
  function paintButton(btn) {
    const light = isLight();
    btn.innerHTML = light ? MOON : SUN;
    btn.title = light ? 'Beralih ke mode gelap' : 'Beralih ke mode terang';
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = $('themeToggle');
    if (!btn) return;
    paintButton(btn);
    btn.addEventListener('click', () => {
      const next = isLight() ? 'dark' : 'light';
      root.dataset.theme = next;
      try { localStorage.setItem(KEY, next); } catch (e) {}
      paintButton(btn);
      listeners.forEach(fn => fn(next));
    });
  });

  return fn => { listeners.push(fn); };
})();

// Menampilkan pesan berhasil atau gagal di kotak pesan.
function showMsg(id, text, kind) {
  const el = $(id);
  el.textContent = text;
  el.className = 'msg' + (el.classList.contains('full') ? ' full' : '') + (kind ? ' ' + kind : '');
}
// Menampilkan pesan berhasil di atas halaman yang hilang sendiri setelah delapan detik.
const flash = (() => {
  let timer;
  return text => {
    showMsg('pageMsg', text, 'ok');
    clearTimeout(timer);
    timer = setTimeout(() => showMsg('pageMsg', '', null), 8000);
  };
})();

// Mengirim permintaan ke API dan mengubah jawaban gagal menjadi pesan kesalahan yang mudah dibaca.
async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const json = await res.json().catch(() => null);
  if (res.status === 401) {
    api.onUnauthorized?.();
    throw new Error(json?.error ?? 'Silakan masuk terlebih dahulu');
  }
  if (!res.ok) {
    const detail = json?.details?.map(d => `${d.field}: ${d.message}`).join('; ');
    throw new Error(detail ? `${json.error} — ${detail}` : json?.error ?? `Gagal (HTTP ${res.status})`);
  }
  return json;
}
// Fungsi yang dijalankan halaman ketika sesi login sudah berakhir, kosong secara bawaan.
api.onUnauthorized = null;

// Menutup jendela dialog ketika pengguna mengklik area di luar kotaknya.
function closeOnBackdrop(dlg) {
  dlg.addEventListener('click', e => { if (e.target === e.currentTarget) dlg.close('cancel'); });
}

// Menampilkan jendela konfirmasi dan menunggu pengguna memilih lanjut atau batal.
function confirmDialog({ title, html, confirmText = 'OK', danger = false }) {
  let dlg = $('confirmModal');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.className = 'modal';
    dlg.id = 'confirmModal';
    dlg.setAttribute('aria-labelledby', 'confirmTitle');
    dlg.setAttribute('aria-describedby', 'confirmText');
    dlg.innerHTML = `<form method="dialog">
      <div class="modal-body">
        <h2 class="modal-title" id="confirmTitle"></h2>
        <p class="modal-text" id="confirmText"></p>
      </div>
      <div class="modal-actions">
        <button value="cancel" class="btn-ghost" id="confirmCancel">Batal</button>
        <button value="ok" class="btn" id="confirmOk">OK</button>
      </div>
    </form>`;
    document.body.appendChild(dlg);
    closeOnBackdrop(dlg);
  }
  const ok = $('confirmOk');
  $('confirmTitle').textContent = title;
  $('confirmText').innerHTML = html;
  ok.textContent = confirmText;
  ok.className = 'btn' + (danger ? ' btn-danger' : '');
  dlg.returnValue = '';
  dlg.showModal();
  $('confirmCancel').focus();
  return new Promise(resolve => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
  });
}
