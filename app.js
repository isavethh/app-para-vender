/* Mi Tienda — ventas e inventario para tienda de ropa.
   Todo se guarda en el propio teléfono (IndexedDB). Funciona sin internet una vez instalada. */
'use strict';

/* =========================================================
   Utilidades
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

const DEFAULTS = {
  storeName: 'Mi Tienda', currency: '$', decimals: 0, numFmt: 'eu',
  newDays: 15, oldDays: 45, codePrefix: 'P', nextCode: 1, lastBackup: '',
  theme: 'esmeralda', appearance: 'auto',
  labelOpts: { size: '50x30', mode: 'barcode', copies: 1, price: true, store: true, name: true }
};
const CATEGORIES = ['Polera', 'Camisa', 'Blusa', 'Polerón', 'Chaqueta', 'Abrigo', 'Pantalón', 'Jeans', 'Short', 'Falda', 'Vestido', 'Buzo', 'Ropa de niño', 'Zapatos', 'Accesorio', 'Otro'];

/** Convierte lo que escribe la persona en número, respetando el formato elegido. */
function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v ?? '').trim().replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  if (S.settings.numFmt === 'us') s = s.replace(/,/g, '');
  else s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
/** Número para mostrar dentro de un campo de texto. */
function inVal(v) {
  if (v === '' || v == null) return '';
  const n = Number(v); if (!isFinite(n)) return '';
  const s = String(Math.round(n * 100) / 100);
  return S.settings.numFmt === 'us' ? s : s.replace('.', ',');
}
function fmtNum(v, d) {
  const us = S.settings.numFmt === 'us';
  let [i, f] = Math.abs(v).toFixed(d).split('.');
  i = i.replace(/\B(?=(\d{3})+(?!\d))/g, us ? ',' : '.');
  return (v < 0 ? '-' : '') + i + (f ? (us ? '.' : ',') + f : '');
}
function money(v) {
  v = Number(v) || 0;
  return (v < 0 ? '-' : '') + S.settings.currency + fmtNum(Math.abs(v), +S.settings.decimals || 0);
}
const roundMoney = v => (+S.settings.decimals ? Math.round(v * 100) / 100 : Math.round(v));
const pct = v => (isFinite(v) ? Math.round(v) : 0) + '%';

const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => isoOf(new Date());
function daysBetween(a, b) {
  const p = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  return Math.round((p(b) - p(a)) / 86400000);
}
const daysSince = iso => (iso ? daysBetween(iso, today()) : 0);
const fmtDate = iso => { if (!iso) return '—'; const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
const fmtTime = ts => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

const ic = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICON = {
  home: ic('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  tag: ic('<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  cart: ic('<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.2a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L21 7H6"/>'),
  box: ic('<path d="M3 7.5l9-4.5 9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>'),
  more: ic('<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  scan: ic('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7.5 8.5v7M10.5 8.5v7M13.5 8.5v7M16.5 8.5v7"/>'),
  print: ic('<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><path d="M6 14h12v7H6z"/>'),
  calc: ic('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01"/>'),
  camera: ic('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>'),
  share: ic('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>'),
  chart: ic('<path d="M4 20h16"/><path d="M7 16v-5M12 16V6M17 16v-8"/>'),
  gear: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  back: ic('<path d="M15 18l-6-6 6-6"/>'),
  alert: ic('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>')
};

/* =========================================================
   Apariencia: color del tema y modo claro / oscuro
   ========================================================= */
const THEMES = {
  esmeralda: { name: 'Esmeralda', l: '#008f6f', d: '#14b38d', t: '#007a5f', g1: '#00735a', g2: '#12b08c' },
  coral: { name: 'Coral', l: '#e0532f', d: '#f06a45', t: '#c03a17', g1: '#c43517', g2: '#f3884f' },
  violeta: { name: 'Violeta', l: '#6a4ce2', d: '#9887ef', t: '#5b3fd6', g1: '#4b31c4', g2: '#9a6cf0' },
  azul: { name: 'Azul', l: '#257de0', d: '#338ced', t: '#1d63c4', g1: '#1953bd', g2: '#3ea0f0' },
  fucsia: { name: 'Fucsia', l: '#d63384', d: '#e24d8b', t: '#b8205a', g1: '#ad1d5e', g2: '#ef6aa0' }
};
const darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const th = THEMES[S.settings.theme] || THEMES.esmeralda, ap = S.settings.appearance;
  const dark = ap === 'dark' || (ap !== 'light' && !!(darkMQ && darkMQ.matches));
  const r = document.documentElement;
  r.dataset.scheme = dark ? 'dark' : 'light';
  r.style.setProperty('--accent', dark ? th.d : th.l);
  r.style.setProperty('--accent-text', dark ? th.d : th.t);
  r.style.setProperty('--g1', th.g1);
  r.style.setProperty('--g2', th.g2);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#0e0e11' : '#f4f4f7';
}
if (darkMQ && darkMQ.addEventListener) darkMQ.addEventListener('change', () => { applyTheme(); if (UI.view === 'reportes') drawCharts(); });

/* Ícono y color suave según el tipo de prenda (solo decorativo). */
const CAT_EMOJI = [
  [/vestido|falda|pollera/, '👗'], [/blusa|top\b/, '👚'], [/camisa/, '👔'], [/polera|camiseta|remera|playera|t-?shirt/, '👕'],
  [/chaqueta|abrigo|parka|casaca|poleron|sudadera|hoodie|sweater|chaleco|cardigan|chomba/, '🧥'],
  [/short|bermuda/, '🩳'], [/jean|pantal|buzo|calza|legging/, '👖'], [/bota/, '👢'], [/zapat|calzado|sandalia|tenis/, '👟'],
  [/bikini|traje de bano|banador/, '👙'], [/calcet|media/, '🧦'], [/gorr|jockey|sombrero/, '🧢'], [/bufanda|panuelo/, '🧣'],
  [/bolso|cartera|mochila|accesorio/, '👜'], [/nino|nina|bebe|infantil/, '🧸'], [/pijama|interior|lenceria/, '🩲']
];
function catLook(it) {
  const c = norm(it && it.category), n = norm(it && it.name);
  const found = CAT_EMOJI.find(([re]) => re.test(c)) || CAT_EMOJI.find(([re]) => re.test(n));
  const key = c || n || '?';
  let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { emoji: found ? found[1] : '', tint: `var(--t${(h % 8) + 1})`, initials: ((it && (it.category || it.name)) || '?').trim().slice(0, 2).toUpperCase() };
}

/** Animación de venta lista. */
function celebrate(total, n) {
  const el = document.createElement('div');
  el.className = 'celebrate';
  el.innerHTML = `<div class="cel-card"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-15"/></svg><b>${money(total)}</b><span>${plural(n, 'prenda vendida', 'prendas vendidas')}</span></div>`;
  document.body.appendChild(el);
  if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
  const bye = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  el.addEventListener('click', bye);
  setTimeout(bye, 1500);
}

/* =========================================================
   Datos (IndexedDB)
   ========================================================= */
const S = { items: [], fardos: [], sales: [], settings: { ...DEFAULTS } };
let db;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('mi-tienda', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const n of ['items', 'fardos', 'sales']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' });
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv', { keyPath: 'k' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function idb(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req ? req.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('Operación cancelada'));
  });
}
/** Guarda (crea o actualiza) un registro en memoria y en el teléfono. */
async function put(store, obj) {
  const arr = S[store], i = arr.findIndex(x => x.id === obj.id);
  if (i >= 0) arr[i] = obj; else arr.push(obj);
  await idb(store, 'readwrite', st => st.put(obj));
}
async function del(store, id) {
  S[store] = S[store].filter(x => x.id !== id);
  await idb(store, 'readwrite', st => st.delete(id));
}
async function saveSettings() { await idb('kv', 'readwrite', st => st.put({ k: 'settings', v: S.settings })); }
async function loadAll() {
  db = await openDB();
  S.items = await idb('items', 'readonly', st => st.getAll());
  S.fardos = await idb('fardos', 'readonly', st => st.getAll());
  S.sales = await idb('sales', 'readonly', st => st.getAll());
  const kv = await idb('kv', 'readonly', st => st.getAll());
  const saved = (kv.find(x => x.k === 'settings') || {}).v || {};
  S.settings = { ...DEFAULTS, ...saved, labelOpts: { ...DEFAULTS.labelOpts, ...(saved.labelOpts || {}) } };
}

/* =========================================================
   Reglas del negocio
   ========================================================= */
const isSold = it => it.status === 'vendido';
const effPrice = it => (it.onSale && num(it.salePrice) > 0 ? num(it.salePrice) : num(it.price));
function ageClass(it) {
  const d = daysSince(it.entryDate);
  if (d >= S.settings.oldDays) return 'old';
  if (d <= S.settings.newDays) return 'new';
  return 'mid';
}
const available = () => S.items.filter(i => !isSold(i));
const oldItems = () => available().filter(i => daysSince(i.entryDate) >= S.settings.oldDays)
  .sort((a, b) => a.entryDate.localeCompare(b.entryDate));
const validSales = () => S.sales.filter(s => !s.voided);
const sumTotal = arr => arr.reduce((a, s) => a + num(s.total), 0);
const sumProfit = arr => arr.reduce((a, s) => a + s.lines.reduce((b, l) => b + num(l.price) - num(l.cost), 0), 0);
const countLines = arr => arr.reduce((a, s) => a + s.lines.length, 0);

/** Códigos: solo letras, números y - . / (para que cualquier lector los entienda). */
function cleanCode(c) {
  return String(c || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9\-./]/g, '');
}
function genCode(skip = []) {
  const prefix = cleanCode(S.settings.codePrefix);
  let n = +S.settings.nextCode || 1, c;
  do { c = prefix + String(n).padStart(5, '0'); n++; } while (S.items.some(i => i.code === c) || skip.includes(c));
  return c;
}
/** Si el código sigue la numeración automática, adelanta el contador. */
function syncCounter(code) {
  const prefix = cleanCode(S.settings.codePrefix);
  const m = code.startsWith(prefix) ? code.slice(prefix.length).match(/^\d+$/) : null;
  if (m && +m[0] >= (+S.settings.nextCode || 1)) S.settings.nextCode = +m[0] + 1;
}
function barcodeSvg(code, opts) {
  try { return Code128.svg(code, opts); } catch { return `<div class="muted">Código no válido para barras</div>`; }
}

/** Calculadora de fardo. */
function calcFardo(f) {
  const total = num(f.cost) + num(f.shipping) + num(f.other);
  const pieces = Math.max(0, Math.floor(num(f.pieces)));
  const bad = Math.min(pieces, Math.max(0, Math.floor(num(f.bad))));
  const sellable = pieces - bad;
  const costPer = sellable > 0 ? total / sellable : 0;
  const tiers = (f.tiers || []).map(t => ({
    label: t.label || '', price: num(t.price),
    qty: String(t.qty ?? '').trim() === '' ? null : Math.max(0, Math.floor(num(t.qty)))
  }));
  const fixed = tiers.reduce((a, t) => a + (t.qty || 0), 0);
  let firstBlank = true;
  for (const t of tiers) if (t.qty === null) { t.qty = firstBlank ? Math.max(0, sellable - fixed) : 0; t.auto = true; firstBlank = false; }
  const priced = tiers.filter(t => t.qty > 0 && t.price > 0);
  const tierQty = priced.reduce((a, t) => a + t.qty, 0);
  const revenue = priced.reduce((a, t) => a + t.qty * t.price, 0);
  const profit = revenue - total;
  const avgPrice = tierQty ? revenue / tierQty : 0;
  return {
    total, pieces, bad, sellable, costPer, tiers, tierQty, revenue, profit, avgPrice,
    margin: revenue > 0 ? (profit / revenue) * 100 : 0,
    roi: total > 0 ? (profit / total) * 100 : 0,
    breakEven: avgPrice > 0 ? Math.ceil(total / avgPrice) : 0
  };
}
function fardoReal(f) {
  const its = S.items.filter(i => i.fardoId === f.id);
  const sold = its.filter(isSold);
  const revenue = sold.reduce((a, i) => a + num(i.soldPrice), 0);
  const total = calcFardo(f).total;
  return { items: its, count: its.length, sold: sold.length, revenue, recovered: total ? (revenue / total) * 100 : 0, profit: revenue - total };
}

/* =========================================================
   Modales
   ========================================================= */
const modals = [];
function openModal(html, { sheet = true } = {}) {
  const w = document.createElement('div');
  w.className = 'modal';
  w.innerHTML = `<div class="backdrop"></div><div class="${sheet ? 'sheet' : 'dialog'}">${html}</div>`;
  $('#modal-root').appendChild(w);
  modals.push(w);
  document.body.classList.add('noscroll');
  if (!sheet) w.querySelector('.backdrop').addEventListener('click', () => closeModal(w));
  w.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(w); });
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('in')));
  return w;
}
function closeModal(w = modals[modals.length - 1]) {
  if (!w) return;
  const i = modals.indexOf(w);
  if (i < 0) return;
  modals.splice(i, 1);
  w.remove();
  w.dispatchEvent(new Event('closed'));
  if (!modals.length) document.body.classList.remove('noscroll');
}
const closeAll = () => { while (modals.length) closeModal(); };

function ask(msg, { ok = 'Aceptar', cancel = 'Cancelar', danger = false } = {}) {
  return new Promise(res => {
    const m = openModal(`<div class="dialog-body"><p>${msg}</p></div>
      <div class="dialog-btns"><button class="btn" data-r="0">${cancel}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${ok}</button></div>`, { sheet: false });
    let done = false;
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-r]');
      if (b) { done = true; closeModal(m); res(b.dataset.r === '1'); }
    });
    m.addEventListener('closed', () => { if (!done) res(false); });
  });
}
const sheetHead = (title, right = '', left = 'Cancelar') =>
  `<div class="sheet-head"><button class="link" data-close>${left}</button><h2>${title}</h2>${right || '<span></span>'}</div>`;

/* =========================================================
   Cámara: escanear códigos
   ========================================================= */
let zxingLoading = null;
function loadZXing() {
  if (window.ZXing) return Promise.resolve();
  return zxingLoading || (zxingLoading = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/zxing.min.js';
    s.onload = res;
    s.onerror = () => { zxingLoading = null; rej(new Error('No se pudo cargar el lector de códigos')); };
    document.head.appendChild(s);
  }));
}
async function scan() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('La cámara solo funciona con la app abierta desde https://'); return null;
  }
  try { await loadZXing(); } catch (e) { toast(e.message); return null; }
  return new Promise(resolve => {
    const m = openModal(`${sheetHead('Escanear código')}
      <div class="sheet-body" style="padding:0"><div class="scan-box"><video playsinline muted autoplay></video><div class="scan-line"></div></div>
      <p class="hint center" style="padding:12px 16px">Apunta la cámara al código de barras de la etiqueta.<br>Funciona también con códigos de fábrica (EAN) y QR.</p></div>`);
    const Z = window.ZXing, F = Z.BarcodeFormat;
    const hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [F.CODE_128, F.CODE_39, F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.QR_CODE]);
    const reader = new Z.BrowserMultiFormatReader(hints, 250);
    let finished = false;
    const finish = v => {
      if (finished) return;
      finished = true;
      try { reader.reset(); } catch { /* ya estaba detenido */ }
      closeModal(m);
      resolve(v);
    };
    m.addEventListener('closed', () => finish(null));
    reader.decodeFromConstraints({ audio: false, video: { facingMode: { ideal: 'environment' } } }, $('video', m), r => {
      if (r) { if (navigator.vibrate) navigator.vibrate(60); finish(r.getText()); }
    }).catch(e => { toast('No se pudo abrir la cámara: ' + (e.message || e.name)); finish(null); });
  });
}
const findByCode = code => { const c = cleanCode(code); return c ? S.items.find(i => i.code === c) : null; };

/* =========================================================
   Fotos
   ========================================================= */
function pickPhoto() {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return res(null);
      try { res(await resizeImage(f, 520)); } catch (e) { toast(e.message); res(null); }
    };
    inp.click();
  });
}
function resizeImage(file, max) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => rej(new Error('No se pudo leer la imagen'));
    img.src = URL.createObjectURL(file);
  });
}

/* =========================================================
   Piezas de interfaz reutilizables
   ========================================================= */
function thumb(it, cls = 'thumb') {
  if (it && it.photo) return `<div class="${cls}"><img src="${it.photo}" alt=""></div>`;
  const l = catLook(it);
  return `<div class="${cls}" style="--tint:${l.tint}">${l.emoji ? `<span class="emo">${l.emoji}</span>` : esc(l.initials)}</div>`;
}
function priceHtml(it) {
  if (isSold(it)) return `<b>${money(it.soldPrice)}</b>`;
  if (it.onSale && num(it.salePrice) > 0) return `<s>${money(it.price)}</s><b class="sale">${money(it.salePrice)}</b>`;
  return `<b>${money(it.price)}</b>`;
}
function ageText(it) {
  if (isSold(it)) return `Vendida ${fmtDate(it.soldDate)}`;
  const d = daysSince(it.entryDate);
  return d <= 0 ? 'Ingresó hoy' : `${plural(d, 'día', 'días')} en tienda`;
}
function rowItem(it, pickable = false) {
  const picked = pickable && UI.selected.has(it.id);
  return `<div class="row ${picked ? 'picked' : ''}" data-act="${pickable ? 'pick' : 'openItem'}" data-id="${it.id}">
    ${pickable ? '<span class="check"></span>' : ''}${thumb(it)}
    <div class="row-main">
      <div class="row-title">${esc(it.name || 'Sin nombre')}${it.size ? ` <span class="pill">${esc(it.size)}</span>` : ''}</div>
      <div class="row-sub">${esc(it.code)}${it.category ? ' · ' + esc(it.category) : ''}</div>
      <div class="row-sub"><span class="age ${isSold(it) ? 'sold' : ageClass(it)}">${ageText(it)}</span>${!isSold(it) && it.onSale ? ' · <span class="sale">En oferta</span>' : ''}</div>
    </div>
    <div class="row-price">${priceHtml(it)}</div></div>`;
}
function badges(it) {
  const b = [];
  if (isSold(it)) b.push('<span class="badge sold">Vendida</span>');
  else {
    const a = ageClass(it);
    b.push(a === 'new' ? '<span class="badge new">Nuevo ingreso</span>' : a === 'old' ? `<span class="badge old">Sin vender +${S.settings.oldDays} días</span>` : '<span class="badge mid">En tienda</span>');
    if (it.onSale) b.push('<span class="badge sale">En oferta</span>');
  }
  return b.join('');
}
const empty = msg => `<div class="empty">${msg}</div>`;
const stat = (label, value, sub = '', cls = '') => `<div class="stat"><span>${label}</span><b class="${cls}">${value}</b><small>${sub}</small></div>`;
const numInput = (id, val, ph = '', extra = '') => `<input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(inVal(val))}" placeholder="${esc(ph)}" ${extra}>`;

/* =========================================================
   Navegación
   ========================================================= */
const UI = { view: 'inicio', invFilter: 'disponibles', invSearch: '', selecting: false, selected: new Set(), cart: [], pay: 'Efectivo' };
const TABS = [['inicio', 'Inicio', ICON.home], ['inventario', 'Inventario', ICON.tag], ['vender', 'Vender', ICON.cart], ['fardos', 'Fardos', ICON.box], ['reportes', 'Reportes', ICON.chart]];
function go(v) {
  if (v === 'ajustes' && UI.view !== 'ajustes') UI.prevView = UI.view;
  UI.view = v; render(); window.scrollTo(0, 0);
}
function render() {
  Charts.hideTip();
  if (!VIEWS[UI.view]) UI.view = 'inicio';
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.view));
  const tab = TABS.find(t => t[0] === UI.view);
  $('#title').textContent = UI.view === 'inicio' ? S.settings.storeName : tab ? tab[1] : 'Ajustes';
  $('#tb-btn').innerHTML = UI.view === 'ajustes' ? ICON.back : ICON.gear;
  $('#tb-btn').setAttribute('aria-label', UI.view === 'ajustes' ? 'Volver' : 'Ajustes');
  $('#view').innerHTML = VIEWS[UI.view]();
  if (AFTER[UI.view]) AFTER[UI.view]();
}

/* =========================================================
   Vista: Inicio
   ========================================================= */
function saludo() { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches'; }
function fechaLarga() {
  const d = new Date();
  return `${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getDay()]} ${d.getDate()} de ${MONTHS_FULL[d.getMonth()]}`;
}
function vInicio() {
  const t = today(), vs = validSales(), now = new Date();
  const days = [];
  for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(isoOf(d)); }
  const byDay = d => vs.filter(s => s.day === d);
  const spark = days.map(d => sumTotal(byDay(d)));
  const sT = byDay(t), sY = byDay(days[12]);
  // Mes actual contra el mismo tramo del mes anterior (del día 1 al día de hoy).
  const mon = t.slice(0, 7), pd = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const pmon = isoOf(pd).slice(0, 7), cutoff = `${pmon}-${String(now.getDate()).padStart(2, '0')}`;
  const sM = vs.filter(s => s.day.startsWith(mon)), sPM = vs.filter(s => s.day.startsWith(pmon) && s.day <= cutoff);
  const pLbl = `1–${now.getDate()} ${MONTHS_FULL[pd.getMonth()].slice(0, 3)}`;
  const avail = available(), old = oldItems();
  const fresh = avail.filter(i => daysSince(i.entryDate) <= S.settings.newDays)
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || (b.created || 0) - (a.created || 0));
  const offers = avail.filter(i => i.onSale);
  const needBackup = S.items.length > 0 && (!S.settings.lastBackup || daysSince(S.settings.lastBackup) >= 7);
  const cats = groupBy(linesIn(periodOf('mes', now.getFullYear(), now.getMonth())), l => l.category || 'Sin categoría').sort((a, b) => b.ventas - a.ventas).slice(0, 4);
  return `
  <div class="greet"><b>${saludo()}</b><span>${cap(fechaLarga())}</span></div>
  <section class="hero-card tappable" data-act="goReportes">
    <div class="hero-row">
      <div>
        <span class="hero-k">Vendido hoy</span>
        <div class="hero-v">${money(sumTotal(sT))}</div>
        <div class="hero-s">${plural(countLines(sT), 'prenda', 'prendas')} · ganancia ${money(sumProfit(sT))}</div>
      </div>
      <div class="hero-spark">${Charts.sparkline(spark, { w: 104, h: 46 })}<small>14 días</small></div>
    </div>
    <span class="delta on-hero flat">Ayer vendiste ${money(sumTotal(sY))}</span>
  </section>
  <div class="quick-actions">
    <button class="qa" data-act="goSell"><span class="qa-i">${ICON.cart}</span>Vender</button>
    <button class="qa" data-act="newItem"><span class="qa-i">${ICON.plus}</span>Prenda</button>
    <button class="qa" data-act="newFardo"><span class="qa-i">${ICON.calc}</span>Fardo</button>
    <button class="qa" data-act="scanInv"><span class="qa-i">${ICON.scan}</span>Escanear</button>
  </div>
  <div class="stats">
    <div class="stat tappable" data-act="goReportes"><span>Vendido en ${MONTHS_FULL[now.getMonth()]}</span><b>${money(sumTotal(sM))}</b>${delta(sumTotal(sM), sumTotal(sPM), pLbl) || `<small>${plural(countLines(sM), 'prenda', 'prendas')}</small>`}</div>
    <div class="stat tappable" data-act="goReportes"><span>Ganancia del mes</span><b class="${sumProfit(sM) >= 0 ? '' : 'neg'}">${money(sumProfit(sM))}</b>${delta(sumProfit(sM), sumProfit(sPM), pLbl) || '<small>venta menos costo</small>'}</div>
    <div class="stat tappable" data-act="invFilter" data-f="disponibles"><span>En tienda</span><b>${avail.length}</b><small>${money(avail.reduce((a, i) => a + effPrice(i), 0))} en venta</small></div>
    <div class="stat tappable ${old.length ? 'warn' : ''}" data-act="invFilter" data-f="antiguas"><span>${old.length ? ICON.alert : ''}Sin vender +${S.settings.oldDays} d</span><b>${old.length}</b><small>${old.length ? 'toca para verlas' : 'todo al día ✓'}</small></div>
  </div>
  ${needBackup ? `<section class="card info tappable" data-act="goAjustes">💾 Haz una <b>copia de seguridad</b> de tus datos. ${S.settings.lastBackup ? 'La última fue hace ' + plural(daysSince(S.settings.lastBackup), 'día', 'días') + '.' : 'Aún no has hecho ninguna.'}</section>` : ''}
  ${old.length ? `<section class="card alert">
      <div class="card-h"><h3>${ICON.alert} ${plural(old.length, 'prenda lleva', 'prendas llevan')} mucho tiempo</h3></div>
      <p class="hint">Más de ${S.settings.oldDays} días sin venderse. Una oferta las hace rotar.</p>
      <div class="list">${old.slice(0, 3).map(i => rowItem(i)).join('')}</div>
      <div class="btn-row"><button class="btn" data-act="invFilter" data-f="antiguas">Ver todas (${old.length})</button><button class="btn primary" data-act="bulkOffer">Poner en oferta</button></div>
    </section>` : ''}
  <section class="sec">
    <div class="sec-h"><h3>Nuevos ingresos</h3>${fresh.length ? `<button class="link" data-act="invFilter" data-f="nuevas">Ver todo</button>` : ''}</div>
    ${fresh.length ? `<div class="carousel">${fresh.slice(0, 12).map(i => `<button class="pcard" data-act="openItem" data-id="${i.id}">
        ${thumb(i, 'pimg')}${i.onSale ? '<span class="ptag">Oferta</span>' : ''}
        <span class="pname">${esc(i.name)}${i.size ? ` · ${esc(i.size)}` : ''}</span>
        <span class="pprice">${i.onSale && num(i.salePrice) > 0 ? `<b class="sale">${money(i.salePrice)}</b>` : `<b>${money(i.price)}</b>`}</span></button>`).join('')}</div>`
      : `<div class="card">${empty(S.items.length ? 'No hay ingresos en los últimos ' + S.settings.newDays + ' días.' : '👋 Empieza registrando un fardo o agregando tu primera prenda.')}</div>`}
  </section>
  ${cats.length ? `<section class="card">
    <div class="card-h"><h3>Lo que más vendes este mes</h3><button class="link" data-act="goReportes">Reportes</button></div>
    ${Charts.hbars(cats.map(c => ({ label: c.key, value: c.ventas, sub: plural(c.n, 'prenda', 'prendas') })), { fmt: v => Charts.compactMoney(v) })}
  </section>` : ''}
  ${offers.length ? `<section class="sec">
    <div class="sec-h"><h3>En oferta</h3><button class="link" data-act="invFilter" data-f="oferta">Ver todo (${offers.length})</button></div>
    <div class="carousel">${offers.slice(0, 12).map(i => `<button class="pcard" data-act="openItem" data-id="${i.id}">${thumb(i, 'pimg')}<span class="ptag">-${Math.round((1 - num(i.salePrice) / num(i.price)) * 100)}%</span>
      <span class="pname">${esc(i.name)}</span><span class="pprice"><s>${money(i.price)}</s> <b class="sale">${money(i.salePrice)}</b></span></button>`).join('')}</div>
  </section>` : ''}`;
}

/* =========================================================
   Vista: Inventario
   ========================================================= */
const FILTERS = [['disponibles', 'Disponibles'], ['nuevas', 'Nuevas'], ['antiguas', 'Sin vender'], ['oferta', 'En oferta'], ['vendidas', 'Vendidas'], ['todas', 'Todas']];
function matchFilter(i, f) {
  if (f === 'todas') return true;
  if (f === 'vendidas') return isSold(i);
  if (isSold(i)) return false;
  if (f === 'nuevas') return daysSince(i.entryDate) <= S.settings.newDays;
  if (f === 'antiguas') return daysSince(i.entryDate) >= S.settings.oldDays;
  if (f === 'oferta') return !!i.onSale;
  return true;
}
function invItems() {
  const q = norm(UI.invSearch).trim(), f = UI.invFilter;
  const arr = S.items.filter(i => matchFilter(i, f) && (!q || norm([i.name, i.code, i.category, i.size, i.brand, i.notes].join(' ')).includes(q)));
  if (f === 'antiguas') arr.sort((a, b) => a.entryDate.localeCompare(b.entryDate));
  else if (f === 'vendidas') arr.sort((a, b) => (b.soldDate || '').localeCompare(a.soldDate || ''));
  else arr.sort((a, b) => b.entryDate.localeCompare(a.entryDate) || (b.created || 0) - (a.created || 0));
  return arr;
}
function vInventario() {
  return `
  <div class="searchbar">
    <input id="inv-q" type="search" placeholder="Buscar nombre, código, talla…" value="${esc(UI.invSearch)}" autocomplete="off" enterkeyhint="search">
    <button class="icon-btn" data-act="scanInv" aria-label="Escanear código">${ICON.scan}</button>
  </div>
  <div class="chips">${FILTERS.map(([k, l]) => `<button class="chip ${UI.invFilter === k ? 'on' : ''}" data-act="invFilter" data-f="${k}">${l} <span>${S.items.filter(i => matchFilter(i, k)).length}</span></button>`).join('')}</div>
  <div class="toolbar">${UI.selecting
    ? `<button class="btn" data-act="selectAll">Marcar / desmarcar todo</button><button class="btn" data-act="toggleSelect">Cancelar</button>`
    : `<button class="btn primary" data-act="newItem">${ICON.plus} Nueva prenda</button><button class="btn" data-act="toggleSelect">${ICON.print} Etiquetas</button>`}</div>
  ${UI.selecting ? '<p class="hint">Toca las prendas para elegir a cuáles imprimir etiqueta.</p>' : ''}
  <div id="inv-list" class="list"></div>
  ${UI.selecting ? `<div class="selbar"><span id="sel-count"></span><div style="display:flex;gap:6px">${UI.invFilter !== 'vendidas' ? '<button class="btn" data-act="offerSelected">Oferta</button>' : ''}<button class="btn primary" data-act="printSelected">Etiquetas</button></div></div>` : ''}`;
}
function renderInvList() {
  const arr = invItems(), el = $('#inv-list');
  if (!el) return;
  el.innerHTML = arr.length ? arr.map(i => rowItem(i, UI.selecting)).join('')
    : empty(UI.invSearch ? 'No se encontró nada con esa búsqueda.' : 'No hay prendas en esta lista.');
  const c = $('#sel-count');
  if (c) c.textContent = plural(UI.selected.size, 'seleccionada', 'seleccionadas');
}
const AFTER = {
  inventario() {
    renderInvList();
    const q = $('#inv-q');
    q.addEventListener('input', () => { UI.invSearch = q.value; renderInvList(); });
    q.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const it = findByCode(q.value);
      if (it) { q.value = ''; UI.invSearch = ''; renderInvList(); openItem(it.id); }
      q.blur();
    });
  }
};

/* =========================================================
   Detalle de prenda
   ========================================================= */
function openItem(id) {
  const it = S.items.find(i => i.id === id);
  if (!it) return;
  const f = S.fardos.find(x => x.id === it.fardoId);
  const price = isSold(it) ? num(it.soldPrice) : effPrice(it);
  const gain = price - num(it.cost);
  const m = openModal(`${sheetHead('Prenda', '<button class="link strong" data-x="edit">Editar</button>', 'Cerrar')}
  <div class="sheet-body">
    ${it.photo ? `<img class="hero" src="${it.photo}" alt="">` : ''}
    <h2 class="it-name">${esc(it.name || 'Sin nombre')}</h2>
    <div class="badges">${badges(it)}</div>
    <div class="price-big">${isSold(it) ? money(it.soldPrice) : it.onSale && num(it.salePrice) > 0 ? `<span class="sale">${money(it.salePrice)}</span><s>${money(it.price)}</s>` : money(it.price)}</div>
    <dl class="kv">
      ${it.category ? `<dt>Categoría</dt><dd>${esc(it.category)}</dd>` : ''}
      ${it.size ? `<dt>Talla</dt><dd>${esc(it.size)}</dd>` : ''}
      ${it.brand ? `<dt>Marca / color</dt><dd>${esc(it.brand)}</dd>` : ''}
      <dt>Costo</dt><dd>${money(it.cost)}</dd>
      <dt>${isSold(it) ? 'Ganancia' : 'Ganarás'}</dt><dd class="${gain >= 0 ? 'pos' : 'neg'}">${money(gain)}${num(it.cost) > 0 ? ` (${pct(gain / num(it.cost) * 100)})` : ''}</dd>
      <dt>Ingresó</dt><dd>${fmtDate(it.entryDate)} · ${plural(daysSince(it.entryDate), 'día', 'días')}</dd>
      ${f ? `<dt>Fardo</dt><dd>${esc(f.name)}</dd>` : ''}
      ${isSold(it) ? `<dt>Vendida</dt><dd>${fmtDate(it.soldDate)} · tardó ${plural(daysBetween(it.entryDate, it.soldDate), 'día', 'días')}</dd>` : ''}
    </dl>
    <div class="bc-box">${barcodeSvg(it.code, { height: 50 })}<div class="mono">${esc(it.code)}</div></div>
    ${it.notes ? `<p class="notes">${esc(it.notes)}</p>` : ''}
    <div class="btn-col">
      ${!isSold(it) ? `<button class="btn primary" data-x="sell">${ICON.cart} Vender ahora</button>
        <button class="btn" data-x="offer">${it.onSale ? 'Quitar oferta' : 'Poner en oferta'}</button>`
      : `<button class="btn" data-x="unsell">Devolución: marcar como disponible</button>`}
      <button class="btn" data-x="print">${ICON.print} Imprimir etiqueta</button>
      <button class="btn danger-t" data-x="del">Eliminar prenda</button>
    </div>
  </div>`);
  m.addEventListener('click', async e => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    if (x === 'edit') { closeModal(m); itemForm(it.id); }
    else if (x === 'sell') { closeAll(); addToCart(it); go('vender'); }
    else if (x === 'offer') {
      if (it.onSale) { it.onSale = false; await put('items', it); toast('Oferta quitada'); closeModal(m); render(); openItem(it.id); }
      else offerDialog([it.id], () => { closeModal(m); openItem(it.id); });
    }
    else if (x === 'unsell') { if (await returnItem(it)) { closeModal(m); render(); openItem(it.id); } }
    else if (x === 'print') printDialog([it.id]);
    else if (x === 'del') {
      if (!await ask(`¿Eliminar “${esc(it.name)}”? Esta acción no se puede deshacer.`, { ok: 'Eliminar', danger: true })) return;
      await del('items', it.id);
      UI.cart = UI.cart.filter(l => l.id !== it.id);
      UI.selected.delete(it.id);
      closeModal(m); render(); toast('Prenda eliminada');
    }
  });
}

/* =========================================================
   Formulario de prenda
   ========================================================= */
function itemForm(id, preset = {}) {
  const orig = id && S.items.find(i => i.id === id);
  const it = orig ? { ...orig } : {
    id: uid(), code: genCode(), name: '', category: '', size: '', brand: '', fardoId: '', cost: '', price: '',
    onSale: false, salePrice: '', entryDate: today(), status: 'disponible', photo: '', notes: '', created: Date.now(), ...preset
  };
  if (preset.code) it.code = cleanCode(preset.code);
  const cats = [...new Set([...CATEGORIES, ...S.items.map(i => i.category).filter(Boolean)])];
  const m = openModal(`${sheetHead(orig ? 'Editar prenda' : 'Nueva prenda', '<button class="link strong" id="f-save">Guardar</button>')}
  <div class="sheet-body">
    <button type="button" class="photo-pick" id="f-photo">${it.photo ? `<img src="${it.photo}" alt="">` : `${ICON.camera}&nbsp; Agregar foto (opcional)`}</button>
    ${it.photo ? '<div class="btn-row"><button class="btn" id="f-photo-del">Quitar foto</button></div>' : ''}
    <label>Nombre o descripción<input id="f-name" value="${esc(it.name)}" placeholder="Ej: Polera Nike negra" autocomplete="off"></label>
    <div class="grid2">
      <label>Categoría<input id="f-cat" list="f-cats" value="${esc(it.category)}" placeholder="Polera, jeans…" autocomplete="off"></label>
      <label>Talla<input id="f-size" value="${esc(it.size)}" placeholder="S, M, 38…" autocomplete="off"></label>
    </div>
    <datalist id="f-cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <label>Marca / color (opcional)<input id="f-brand" value="${esc(it.brand)}" autocomplete="off"></label>
    <label>¿De qué fardo viene?<select id="f-fardo"><option value="">— Ninguno / compra suelta —</option>
      ${S.fardos.slice().sort((a, b) => b.date.localeCompare(a.date)).map(f => `<option value="${f.id}" ${f.id === it.fardoId ? 'selected' : ''}>${esc(f.name)} (${money(calcFardo(f).costPer)} c/u)</option>`).join('')}</select></label>
    <div class="grid2">
      <label>Me costó${numInput('f-cost', it.cost, '0')}</label>
      <label>Precio de venta${numInput('f-price', it.price, '0')}</label>
    </div>
    <div class="hint" id="f-gain"></div>
    <label class="switch-row">En oferta <input type="checkbox" id="f-onsale" ${it.onSale ? 'checked' : ''}></label>
    <div id="f-salebox" ${it.onSale ? '' : 'hidden'}>
      <label>Precio de oferta${numInput('f-sale', it.salePrice, '0')}</label>
      <div class="seg" id="f-pcts">${[10, 20, 30, 50].map(p => `<button type="button" data-p="${p}">-${p}%</button>`).join('')}</div>
    </div>
    <label>Fecha de ingreso<input type="date" id="f-date" value="${esc(it.entryDate)}"></label>
    <label>Código de la prenda
      <div class="inline"><input id="f-code" class="mono" value="${esc(it.code)}" autocomplete="off" autocapitalize="characters">
      <button type="button" class="icon-btn" id="f-scan" aria-label="Escanear código existente">${ICON.scan}</button></div></label>
    <p class="hint">Se genera solo, pero puedes escribir tu propio código o escanear el de la etiqueta original.</p>
    <div class="bc-box" id="f-bc"></div>
    <label>Notas<textarea id="f-notes" placeholder="Detalles, fallas, ubicación…">${esc(it.notes)}</textarea></label>
    ${orig ? '' : '<div class="btn-row"><button class="btn" id="f-save-new">Guardar y agregar otra</button></div>'}
  </div>`);
  const g = s => $(s, m);
  const updGain = () => {
    const c = num(g('#f-cost').value), p = num(g('#f-price').value), sp = num(g('#f-sale').value);
    const on = g('#f-onsale').checked && sp > 0, eff = on ? sp : p;
    g('#f-gain').innerHTML = p > 0 ? `Ganancia por esta prenda: <b class="${eff - c >= 0 ? 'pos' : 'neg'}">${money(eff - c)}</b>${c > 0 ? ` (${pct((eff - c) / c * 100)} sobre lo que costó)` : ''}${on ? ' con precio de oferta' : ''}` : '';
  };
  const updBc = () => { const c = cleanCode(g('#f-code').value); g('#f-bc').innerHTML = c ? barcodeSvg(c, { height: 40 }) : '<span class="muted">Escribe un código</span>'; };
  ['#f-cost', '#f-price', '#f-sale'].forEach(s => g(s).addEventListener('input', updGain));
  g('#f-code').addEventListener('input', updBc);
  g('#f-onsale').addEventListener('change', () => { g('#f-salebox').hidden = !g('#f-onsale').checked; updGain(); });
  g('#f-pcts').addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const p = num(g('#f-price').value);
    if (!p) return toast('Primero escribe el precio de venta');
    g('#f-sale').value = inVal(roundMoney(p * (1 - b.dataset.p / 100))); updGain();
  });
  g('#f-fardo').addEventListener('change', () => {
    const f = S.fardos.find(x => x.id === g('#f-fardo').value);
    if (!f) return;
    const c = calcFardo(f);
    g('#f-cost').value = inVal(roundMoney(c.costPer));
    if (!num(g('#f-price').value) && c.tiers[0] && c.tiers[0].price) g('#f-price').value = inVal(c.tiers[0].price);
    updGain();
  });
  g('#f-photo').addEventListener('click', async () => {
    const p = await pickPhoto();
    if (p) { it.photo = p; g('#f-photo').innerHTML = `<img src="${p}" alt="">`; }
  });
  g('#f-photo-del')?.addEventListener('click', () => { it.photo = ''; g('#f-photo').innerHTML = `${ICON.camera}&nbsp; Agregar foto (opcional)`; });
  g('#f-scan').addEventListener('click', async () => { const c = await scan(); if (c) { g('#f-code').value = cleanCode(c); updBc(); } });
  updGain(); updBc();

  async function save(another) {
    const code = cleanCode(g('#f-code').value);
    if (!code) return toast('La prenda necesita un código');
    const dup = S.items.find(i => i.code === code && i.id !== it.id);
    if (dup) return toast(`El código ${code} ya lo usa “${dup.name}”`);
    const onSale = g('#f-onsale').checked;
    Object.assign(it, {
      code, name: g('#f-name').value.trim() || g('#f-cat').value.trim() || 'Prenda',
      category: g('#f-cat').value.trim(), size: g('#f-size').value.trim(), brand: g('#f-brand').value.trim(),
      fardoId: g('#f-fardo').value, cost: num(g('#f-cost').value), price: num(g('#f-price').value),
      onSale, salePrice: num(g('#f-sale').value), entryDate: g('#f-date').value || today(), notes: g('#f-notes').value.trim()
    });
    if (onSale && !it.salePrice) return toast('Escribe el precio de oferta o desactiva la oferta');
    await put('items', it);
    syncCounter(code); await saveSettings();
    closeModal(m); render();
    toast(orig ? 'Cambios guardados' : 'Prenda guardada');
    if (another) itemForm(null, { category: it.category, fardoId: it.fardoId, cost: it.cost, price: it.price, entryDate: it.entryDate });
  }
  g('#f-save').addEventListener('click', () => save(false));
  g('#f-save-new')?.addEventListener('click', () => save(true));
}

/* =========================================================
   Ofertas
   ========================================================= */
function offerDialog(ids, onDone) {
  const items = ids.map(id => S.items.find(i => i.id === id)).filter(i => i && !isSold(i));
  if (!items.length) return toast('No hay prendas disponibles seleccionadas');
  const single = items.length === 1 ? items[0] : null;
  const m = openModal(`${sheetHead('Poner en oferta', '<button class="link strong" id="o-ok">Aplicar</button>')}
  <div class="sheet-body">
    <p class="muted">${single ? `${esc(single.name)} · precio normal ${money(single.price)}` : `${items.length} prendas seleccionadas`}</p>
    <label>Descuento</label>
    <div class="seg" id="o-pct">${[10, 20, 30, 40, 50, 60, 70].map(p => `<button type="button" data-p="${p}" class="${p === 30 ? 'on' : ''}">-${p}%</button>`).join('')}</div>
    ${single ? `<label>…o escribe el precio de oferta exacto${numInput('o-price', '', 'Opcional')}</label>` : ''}
    <label>Redondear el precio
      <select id="o-round"><option value="0">No redondear</option>${[10, 50, 100, 500, 1000].map(r => `<option value="${r}" ${!+S.settings.decimals && r === 100 ? 'selected' : ''}>A múltiplos de ${fmtNum(r, 0)}</option>`).join('')}</select></label>
    <div class="form-sec">Así quedarán</div>
    <div id="o-prev"></div>
  </div>`);
  let p = 30;
  const calc = it => {
    const exact = single && num($('#o-price', m).value);
    if (exact) return exact;
    const r = +$('#o-round', m).value, v = num(it.price) * (1 - p / 100);
    return r ? Math.max(r, Math.round(v / r) * r) : roundMoney(v);
  };
  const prev = () => {
    $('#o-prev', m).innerHTML = items.slice(0, 30).map(it => `<div class="pv"><span>${esc(it.name)}</span><span><s class="muted">${money(it.price)}</s> → <b class="sale">${money(calc(it))}</b></span></div>`).join('')
      + (items.length > 30 ? `<p class="muted">…y ${items.length - 30} más</p>` : '');
  };
  $('#o-pct', m).addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    p = +b.dataset.p; $$('#o-pct button', m).forEach(x => x.classList.toggle('on', x === b));
    if (single) $('#o-price', m).value = '';
    prev();
  });
  $('#o-round', m).addEventListener('change', prev);
  if (single) $('#o-price', m).addEventListener('input', prev);
  prev();
  $('#o-ok', m).addEventListener('click', async () => {
    for (const it of items) {
      const v = calc(it);
      if (v > 0 && v < num(it.price)) { it.onSale = true; it.salePrice = v; await put('items', it); }
    }
    closeModal(m); render();
    toast(items.length === 1 ? 'Prenda en oferta' : `${items.length} prendas en oferta`);
    if (onDone) onDone();
  });
}

/* =========================================================
   Vista: Vender
   ========================================================= */
function addToCart(it) {
  if (!it) return false;
  if (isSold(it)) { toast('Esa prenda ya está vendida'); return false; }
  if (UI.cart.some(l => l.id === it.id)) { toast('Ya está en la venta'); return false; }
  UI.cart.push({ id: it.id, price: effPrice(it) });
  toast('Agregada: ' + it.name);
  return true;
}
function cartTotal() { return UI.cart.reduce((a, l) => a + num(l.price), 0); }
function vVender() {
  UI.cart = UI.cart.filter(l => S.items.some(i => i.id === l.id && !isSold(i)));
  const total = cartTotal();
  const recent = S.sales.slice().sort((a, b) => b.ts - a.ts).slice(0, 25);
  return `
  <section class="card">
    <div class="searchbar">
      <input id="sell-q" type="search" placeholder="Código o nombre de la prenda" autocomplete="off" enterkeyhint="go">
      <button class="icon-btn" data-act="scanSell" aria-label="Escanear">${ICON.scan}</button>
    </div>
    <div id="sell-res" class="list"></div>
  </section>
  <section class="card">
    <div class="card-h"><h3>Venta actual</h3>${UI.cart.length ? '<button class="link" data-act="clearCart">Vaciar</button>' : ''}</div>
    ${UI.cart.length ? UI.cart.map((l, i) => {
      const it = S.items.find(x => x.id === l.id);
      return `<div class="cart-line">${thumb(it)}<div class="row-main"><div class="row-title">${esc(it.name)}${it.size ? ` <span class="pill">${esc(it.size)}</span>` : ''}</div>
        <div class="row-sub">${esc(it.code)}${it.onSale ? ' · <span class="sale">oferta</span>' : ''}</div></div>
        <input class="cart-price" data-i="${i}" inputmode="decimal" value="${esc(inVal(l.price))}" aria-label="Precio">
        <button class="icon-btn" data-act="rmLine" data-i="${i}" aria-label="Quitar">×</button></div>`;
    }).join('') : empty('Escanea la etiqueta o busca la prenda para agregarla.')}
    ${UI.cart.length ? `
      <div class="total-row"><span>Total</span><b id="cart-total">${money(total)}</b></div>
      <div class="seg" id="pay">${['Efectivo', 'Transferencia', 'Tarjeta'].map(p => `<button data-act="pay" data-p="${p}" class="${UI.pay === p ? 'on' : ''}">${p}</button>`).join('')}</div>
      <button class="btn primary big" data-act="checkout" id="checkout">Cobrar ${money(total)}</button>` : ''}
  </section>
  <section class="card">
    <div class="card-h"><h3>Ventas recientes</h3></div>
    ${recent.length ? `<div class="list">${recent.map(saleRow).join('')}</div>` : empty('Todavía no hay ventas.')}
  </section>`;
}
function saleRow(s) {
  const label = s.lines.length === 1 ? esc(s.lines[0].name) : `${s.lines.length} prendas`;
  const when = s.day === today() ? 'Hoy ' + fmtTime(s.ts) : fmtDate(s.day) + ' ' + fmtTime(s.ts);
  return `<div class="row sale-row ${s.voided ? 'voided' : ''}" data-act="openSale" data-id="${s.id}">
    <div class="row-main"><div class="row-title">${label}</div><div class="row-sub">${when} · ${esc(s.method)}${s.voided ? ' · ANULADA' : ''}</div></div>
    <div class="row-price"><b>${money(s.total)}</b></div></div>`;
}
AFTER.vender = () => {
  const q = $('#sell-q'), res = $('#sell-res');
  const results = () => {
    const t = norm(q.value).trim();
    if (!t) return [];
    return available().filter(i => norm([i.code, i.name, i.category, i.size, i.brand].join(' ')).includes(t) && !UI.cart.some(l => l.id === i.id)).slice(0, 8);
  };
  q.addEventListener('input', () => {
    const r = results();
    res.innerHTML = q.value.trim() ? (r.length ? r.map(i => rowItem(i).replace('data-act="openItem"', 'data-act="addCart"')).join('') : empty('No hay prendas disponibles con eso.')) : '';
  });
  q.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const exact = findByCode(q.value), r = results();
    const it = exact || (r.length === 1 ? r[0] : null);
    if (it) { if (addToCart(it)) render(); setTimeout(() => $('#sell-q')?.focus(), 50); }
    else if (q.value.trim()) toast('No se encontró ese código');
  });
  $$('.cart-price').forEach(inp => inp.addEventListener('input', () => {
    UI.cart[+inp.dataset.i].price = num(inp.value);
    const t = money(cartTotal());
    $('#cart-total').textContent = t; $('#checkout').textContent = 'Cobrar ' + t;
  }));
};
async function checkout() {
  const lines = UI.cart.map(l => {
    const it = S.items.find(x => x.id === l.id);
    return it && !isSold(it) ? { id: it.id, code: it.code, name: it.name, category: it.category, size: it.size || '', price: num(l.price), cost: num(it.cost) } : null;
  }).filter(Boolean);
  if (!lines.length) return;
  const sale = { id: uid(), ts: Date.now(), day: today(), lines, total: lines.reduce((a, l) => a + l.price, 0), method: UI.pay, voided: false };
  await put('sales', sale);
  for (const l of lines) {
    const it = S.items.find(x => x.id === l.id);
    Object.assign(it, { status: 'vendido', soldDate: sale.day, soldPrice: l.price, saleId: sale.id });
    await put('items', it);
  }
  UI.cart = [];
  render();
  celebrate(sale.total, lines.length);
}
function openSale(id) {
  const s = S.sales.find(x => x.id === id);
  if (!s) return;
  const profit = s.lines.reduce((a, l) => a + l.price - l.cost, 0);
  const m = openModal(`${sheetHead('Venta', '', 'Cerrar')}
  <div class="sheet-body">
    <p class="muted">${fmtDate(s.day)} · ${fmtTime(s.ts)} · ${esc(s.method)}${s.voided ? ' · <b class="neg">ANULADA</b>' : ''}</p>
    <div class="card">${s.lines.map(l => `<div class="pv"><span>${esc(l.name)} <span class="muted mono">${esc(l.code)}</span></span><b>${money(l.price)}</b></div>`).join('')}
      <div class="total-row"><span>Total</span><b>${money(s.total)}</b></div>
      <div class="muted">Ganancia de esta venta: <b class="${profit >= 0 ? 'pos' : 'neg'}">${money(profit)}</b></div></div>
    ${s.voided ? '' : '<div class="btn-col"><button class="btn danger-t" id="s-void">Anular venta (las prendas vuelven a la tienda)</button></div>'}
  </div>`);
  $('#s-void', m)?.addEventListener('click', async () => {
    if (!await ask('¿Anular esta venta? Las prendas volverán a estar disponibles.', { ok: 'Anular venta', danger: true })) return;
    s.voided = true;
    await put('sales', s);
    for (const l of s.lines) {
      const it = S.items.find(i => i.id === l.id);
      if (it && it.saleId === s.id) { Object.assign(it, { status: 'disponible', soldDate: '', soldPrice: 0, saleId: '' }); await put('items', it); }
    }
    closeModal(m); render(); toast('Venta anulada');
  });
}
async function returnItem(it) {
  if (!await ask('¿Marcar esta prenda como disponible otra vez? Se quitará de su venta.', { ok: 'Sí, devolver' })) return false;
  const s = S.sales.find(x => x.id === it.saleId);
  if (s) {
    s.lines = s.lines.filter(l => l.id !== it.id);
    s.total = s.lines.reduce((a, l) => a + l.price, 0);
    if (!s.lines.length) s.voided = true;
    await put('sales', s);
  }
  Object.assign(it, { status: 'disponible', soldDate: '', soldPrice: 0, saleId: '' });
  await put('items', it);
  toast('Prenda disponible otra vez');
  return true;
}

/* =========================================================
   Vista: Fardos
   ========================================================= */
function vFardos() {
  const list = S.fardos.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
  return `
  <button class="btn primary big" data-act="newFardo">${ICON.calc} Calcular / registrar un fardo</button>
  <p class="hint center">Calcula cuánto te cuesta cada prenda y cuánto vas a ganar según el precio que les pongas.</p>
  ${list.length ? list.map(fardoCard).join('') : empty('Aún no registras fardos.')}`;
}
function fardoCard(f) {
  const c = calcFardo(f), r = fardoReal(f);
  return `<section class="card fardo" data-act="openFardo" data-id="${f.id}">
    <div class="card-h"><h3>${esc(f.name)}</h3><span class="muted">${fmtDate(f.date)}</span></div>
    <div class="mini-stats">
      <div><span>Inversión</span><b>${money(c.total)}</b></div>
      <div><span>Costo c/prenda</span><b>${money(c.costPer)}</b></div>
      <div><span>Ganancia estimada</span><b class="${c.profit >= 0 ? 'pos' : 'neg'}">${money(c.profit)}</b></div>
    </div>
    <div class="progress"><div style="width:${Math.max(0, Math.min(100, r.recovered))}%"></div></div>
    <div class="row-sub" style="margin-top:6px">${r.sold} de ${r.count || c.sellable} vendidas · recuperado ${pct(r.recovered)} (${money(r.revenue)})</div>
  </section>`;
}
function resultsHtml(c) {
  const sug = [50, 100, 150, 200].map(p => `${p}% → <b>${money(roundMoney(c.costPer * (1 + p / 100)))}</b>`).join(' · ');
  return `<div class="results ${c.revenue > 0 && c.profit < 0 ? 'neg-bg' : ''}">
    <div class="res-top">
      <div><span>Te cuesta cada prenda</span><b>${money(c.costPer)}</b></div>
      <div><span>Vas a ganar</span><b class="${c.profit >= 0 ? 'pos' : 'neg'}">${c.revenue ? money(c.profit) : '—'}</b></div>
    </div>
    <div class="res-grid">
      <span>Inversión total</span><b>${money(c.total)}</b>
      <span>Prendas para vender</span><b>${c.sellable}${c.bad ? ` <span class="muted">(${c.bad} dañadas)</span>` : ''}</b>
      <span>Venta total estimada</span><b>${money(c.revenue)}</b>
      <span>Precio promedio</span><b>${money(c.avgPrice)}</b>
      <span>Margen sobre la venta</span><b>${c.revenue ? pct(c.margin) : '—'}</b>
      <span>Ganancia sobre lo invertido</span><b>${c.total && c.revenue ? pct(c.roi) : '—'}</b>
    </div>
    ${c.tiers.filter(t => t.qty > 0 && t.price > 0).map(t => `<div class="tier-res">${esc(t.label || 'Precio')}: ${t.qty} × ${money(t.price)} = <b>${money(t.qty * t.price)}</b> · ganas <b class="${t.price - c.costPer >= 0 ? 'pos' : 'neg'}">${money(t.price - c.costPer)}</b> por prenda</div>`).join('')}
    ${c.breakEven ? `<div class="res-note">Recuperas lo invertido al vender <b>${c.breakEven} de ${c.sellable}</b> prendas. Desde ahí, todo es ganancia.</div>` : ''}
    ${c.tierQty && c.tierQty !== c.sellable ? `<div class="res-note warn">Pusiste precio a ${c.tierQty} prendas, pero tienes ${c.sellable} para vender.</div>` : ''}
    ${c.costPer ? `<div class="res-note">Precio sugerido por prenda para ganar: ${sug}</div>` : ''}
  </div>`;
}
function fardoForm(id) {
  const orig = id && S.fardos.find(x => x.id === id);
  const f = orig ? JSON.parse(JSON.stringify(orig)) : {
    id: uid(), name: '', supplier: '', date: today(), cost: '', shipping: '', other: '', pieces: '', bad: '',
    tiers: [{ label: 'Todas', qty: '', price: '' }], notes: '', created: Date.now()
  };
  if (!f.tiers || !f.tiers.length) f.tiers = [{ label: '', qty: '', price: '' }];
  const oldCostPer = orig ? calcFardo(orig).costPer : 0;
  const m = openModal(`${sheetHead(orig ? 'Editar fardo' : 'Calculadora de fardo', '<button class="link strong" id="ff-save">Guardar</button>')}
  <div class="sheet-body">
    <div class="form-sec">1 · Lo que pagaste</div>
    <div class="grid2">
      <label>Precio del fardo${numInput('ff-cost', f.cost, '0')}</label>
      <label>Transporte / envío${numInput('ff-shipping', f.shipping, '0')}</label>
    </div>
    <label>Otros gastos (aduana, bolsas, lavado…)${numInput('ff-other', f.other, '0')}</label>
    <div class="form-sec">2 · Lo que venía</div>
    <div class="grid2">
      <label>Cantidad de prendas${numInput('ff-pieces', f.pieces, '0', 'inputmode="numeric"')}</label>
      <label>Dañadas / no se venden${numInput('ff-bad', f.bad, '0', 'inputmode="numeric"')}</label>
    </div>
    <div class="form-sec">3 · Precio al que vas a vender</div>
    <p class="hint">Puedes separar por calidad. Ej: 20 de “primera” a 8.000 y el resto de “segunda” a 4.000. Si dejas la cantidad vacía, se usan todas las que quedan.</p>
    <div class="tier-h"><span>Tipo</span><span>Cantidad</span><span>Precio c/u</span><span></span></div>
    <div id="ff-tiers"></div>
    <div class="btn-row"><button type="button" class="btn" id="ff-addtier">+ Agregar otro precio</button></div>
    <div id="ff-res"></div>
    <div class="form-sec">4 · Datos para guardarlo</div>
    <label>Nombre del fardo<input id="ff-name" value="${esc(f.name)}" placeholder="Ej: Fardo poleras USA #3" autocomplete="off"></label>
    <div class="grid2">
      <label>Proveedor<input id="ff-sup" value="${esc(f.supplier)}" autocomplete="off"></label>
      <label>Fecha de compra<input type="date" id="ff-date" value="${esc(f.date)}"></label>
    </div>
    <label>Notas<textarea id="ff-notes">${esc(f.notes)}</textarea></label>
  </div>`);
  const g = s => $(s, m);
  const drawTiers = () => {
    g('#ff-tiers').innerHTML = f.tiers.map((t, i) => `<div class="tier" data-i="${i}">
      <input data-k="label" value="${esc(t.label)}" placeholder="Ej: Primera" autocomplete="off">
      <input data-k="qty" inputmode="numeric" value="${esc(inVal(t.qty))}" placeholder="resto" autocomplete="off">
      <input data-k="price" inputmode="decimal" value="${esc(inVal(t.price))}" placeholder="0" autocomplete="off">
      <button type="button" class="icon-btn" data-rm="${i}" aria-label="Quitar" ${f.tiers.length === 1 ? 'disabled style="visibility:hidden"' : ''}>×</button></div>`).join('');
  };
  const read = () => {
    for (const k of ['cost', 'shipping', 'other', 'pieces', 'bad']) f[k] = g('#ff-' + k).value.trim() === '' ? '' : num(g('#ff-' + k).value);
    $$('.tier', m).forEach(row => {
      const t = f.tiers[+row.dataset.i];
      t.label = $('[data-k=label]', row).value.trim();
      t.qty = $('[data-k=qty]', row).value.trim() === '' ? '' : num($('[data-k=qty]', row).value);
      t.price = num($('[data-k=price]', row).value);
    });
    f.name = g('#ff-name').value.trim(); f.supplier = g('#ff-sup').value.trim();
    f.date = g('#ff-date').value || today(); f.notes = g('#ff-notes').value.trim();
  };
  const upd = () => { read(); g('#ff-res').innerHTML = resultsHtml(calcFardo(f)); };
  drawTiers(); upd();
  g('.sheet-body').addEventListener('input', upd);
  g('#ff-addtier').addEventListener('click', () => { read(); f.tiers.push({ label: '', qty: '', price: '' }); drawTiers(); upd(); });
  g('#ff-tiers').addEventListener('click', e => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    read(); f.tiers.splice(+b.dataset.rm, 1); drawTiers(); upd();
  });
  g('#ff-save').addEventListener('click', async () => {
    read();
    if (!(num(f.cost) > 0)) return toast('Escribe cuánto pagaste por el fardo');
    if (!(num(f.pieces) > 0)) return toast('Escribe cuántas prendas venían');
    if (!f.name) f.name = `Fardo ${fmtDate(f.date)}`;
    f.tiers = f.tiers.filter(t => t.label || t.qty !== '' || t.price);
    if (!f.tiers.length) f.tiers = [{ label: '', qty: '', price: '' }];
    await put('fardos', f);
    closeModal(m); render();
    toast('Fardo guardado');
    const c = calcFardo(f);
    const linked = S.items.filter(i => i.fardoId === f.id && !isSold(i));
    if (orig && linked.length && Math.abs(c.costPer - oldCostPer) > 0.005) {
      if (await ask(`El costo por prenda cambió a ${money(c.costPer)}. ¿Actualizar el costo de las ${linked.length} prendas disponibles de este fardo?`, { ok: 'Actualizar' })) {
        for (const it of linked) { it.cost = roundMoney(c.costPer); await put('items', it); }
        toast('Costos actualizados');
      }
    }
    if (!orig) {
      if (await ask('¿Quieres registrar ahora las prendas de este fardo para imprimir sus etiquetas?', { ok: 'Sí, registrar', cancel: 'Después' })) bulkAdd(f.id);
      else openFardo(f.id);
    } else openFardo(f.id);
  });
}
function openFardo(id) {
  const f = S.fardos.find(x => x.id === id);
  if (!f) return;
  const c = calcFardo(f), r = fardoReal(f);
  const avail = r.items.filter(i => !isSold(i));
  const m = openModal(`${sheetHead('Fardo', '<button class="link strong" data-x="edit">Editar</button>', 'Cerrar')}
  <div class="sheet-body">
    <h2 class="it-name">${esc(f.name)}</h2>
    <p class="muted">${fmtDate(f.date)}${f.supplier ? ' · ' + esc(f.supplier) : ''}</p>
    <div class="card">
      <div class="card-h"><h3>Cómo va en la realidad</h3></div>
      <div class="progress"><div style="width:${Math.max(0, Math.min(100, r.recovered))}%"></div></div>
      <div class="res-grid" style="margin-top:10px">
        <span>Prendas registradas</span><b>${r.count} de ${c.sellable}</b>
        <span>Vendidas</span><b>${r.sold}</b>
        <span>Dinero recibido</span><b>${money(r.revenue)}</b>
        <span>Inversión recuperada</span><b>${pct(r.recovered)}</b>
        <span>${r.profit >= 0 ? 'Ganancia real hasta hoy' : 'Falta para recuperar'}</span><b class="${r.profit >= 0 ? 'pos' : 'neg'}">${money(Math.abs(r.profit))}</b>
      </div>
    </div>
    <div class="form-sec">Lo que calculaste</div>
    ${resultsHtml(c)}
    <div class="btn-col">
      <button class="btn primary" data-x="bulk">${ICON.plus} Registrar prendas de este fardo</button>
      ${avail.length ? `<button class="btn" data-x="print">${ICON.print} Etiquetas de las ${avail.length} disponibles</button>
      <button class="btn" data-x="offer">Poner en oferta las que quedan</button>` : ''}
    </div>
    <div class="form-sec">Prendas (${r.count})</div>
    <div class="list">${r.items.length ? r.items.sort((a, b) => (a.created || 0) - (b.created || 0)).map(i => rowItem(i)).join('') : empty('Aún no registras prendas de este fardo.')}</div>
    <div class="btn-col"><button class="btn danger-t" data-x="del">Eliminar fardo</button></div>
  </div>`);
  m.addEventListener('click', async e => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    if (x === 'edit') { closeModal(m); fardoForm(f.id); }
    else if (x === 'bulk') { closeModal(m); bulkAdd(f.id); }
    else if (x === 'print') printDialog(avail.map(i => i.id));
    else if (x === 'offer') offerDialog(avail.map(i => i.id), () => { closeModal(m); openFardo(f.id); });
    else if (x === 'del') {
      if (!await ask(`¿Eliminar el fardo “${esc(f.name)}”? Sus prendas NO se borran, solo quedan sin fardo.`, { ok: 'Eliminar', danger: true })) return;
      for (const it of r.items) { it.fardoId = ''; await put('items', it); }
      await del('fardos', f.id);
      closeModal(m); render(); toast('Fardo eliminado');
    }
  });
}
function bulkAdd(fardoId) {
  const f = S.fardos.find(x => x.id === fardoId);
  if (!f) return;
  const c = calcFardo(f), existing = S.items.filter(i => i.fardoId === f.id).length;
  const tiers = c.tiers.filter(t => t.qty > 0);
  const t0 = tiers[0] || { qty: Math.max(0, c.sellable - existing), price: 0 };
  const m = openModal(`${sheetHead('Registrar prendas', '<button class="link strong" id="b-ok">Crear</button>')}
  <div class="sheet-body">
    <p class="muted">${esc(f.name)} · ya registradas: ${existing} de ${c.sellable}</p>
    ${tiers.length > 1 ? `<label>Usar los datos de</label><div class="seg" id="b-tiers">${tiers.map((t, i) => `<button type="button" data-i="${i}" class="${i === 0 ? 'on' : ''}">${esc(t.label || 'Precio ' + (i + 1))}: ${t.qty} × ${money(t.price)}</button>`).join('')}</div>` : ''}
    <label>¿Cuántas prendas crear?${numInput('b-qty', Math.min(t0.qty, Math.max(1, c.sellable - existing)) || '', '0', 'inputmode="numeric"')}</label>
    <label>Nombre<input id="b-name" placeholder="Ej: Polera" value="${esc(t0.label && t0.label !== 'Todas' ? t0.label : '')}" autocomplete="off"></label>
    <div class="grid2">
      <label>Categoría<input id="b-cat" list="b-cats" autocomplete="off"></label>
      <label>Talla (opcional)<input id="b-size" autocomplete="off"></label>
    </div>
    <datalist id="b-cats">${[...new Set([...CATEGORIES, ...S.items.map(i => i.category).filter(Boolean)])].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <div class="grid2">
      <label>Costo c/u${numInput('b-cost', roundMoney(c.costPer), '0')}</label>
      <label>Precio de venta${numInput('b-price', t0.price || '', '0')}</label>
    </div>
    <label>Fecha de ingreso a la tienda<input type="date" id="b-date" value="${today()}"></label>
    <p class="hint" id="b-codes"></p>
    <p class="hint">Después puedes abrir cada prenda para cambiarle la talla, la foto o el precio.</p>
  </div>`);
  const g = s => $(s, m);
  const updCodes = () => {
    const n = Math.min(500, Math.max(0, Math.floor(num(g('#b-qty').value))));
    if (!n) { g('#b-codes').textContent = ''; return; }
    const first = genCode(), codes = [first];
    if (n > 1) { for (let i = 1; i < n; i++) codes.push(genCode(codes)); }
    g('#b-codes').innerHTML = `Códigos: <b class="mono">${first}</b>${n > 1 ? ` a <b class="mono">${codes[n - 1]}</b>` : ''}`;
  };
  g('#b-qty').addEventListener('input', updCodes);
  updCodes();
  g('#b-tiers')?.addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    const t = tiers[+b.dataset.i];
    $$('#b-tiers button', m).forEach(x => x.classList.toggle('on', x === b));
    g('#b-qty').value = t.qty; g('#b-price').value = inVal(t.price);
    if (t.label && t.label !== 'Todas') g('#b-name').value = t.label;
    updCodes();
  });
  g('#b-ok').addEventListener('click', async () => {
    const n = Math.floor(num(g('#b-qty').value));
    if (n < 1) return toast('Escribe cuántas prendas crear');
    if (n > 500) return toast('Máximo 500 prendas a la vez');
    const base = { name: g('#b-name').value.trim() || g('#b-cat').value.trim() || 'Prenda', category: g('#b-cat').value.trim(), size: g('#b-size').value.trim(), cost: num(g('#b-cost').value), price: num(g('#b-price').value), entryDate: g('#b-date').value || today() };
    const ids = [], used = [];
    for (let k = 0; k < n; k++) {
      const code = genCode(used); used.push(code);
      const it = { id: uid(), code, brand: '', fardoId: f.id, onSale: false, salePrice: 0, status: 'disponible', photo: '', notes: '', created: Date.now() + k, ...base };
      await put('items', it); ids.push(it.id); syncCounter(code);
    }
    await saveSettings();
    closeModal(m); render();
    toast(`${n} prendas creadas`);
    if (await ask(`¿Imprimir ahora las ${n} etiquetas?`, { ok: 'Imprimir', cancel: 'Después' })) printDialog(ids);
  });
}

/* =========================================================
   Etiquetas: imprimir o guardar como imagen
   ========================================================= */
const LABEL_SIZES = [['50x30', 'Etiqueta 50 × 30 mm', 50, 30], ['40x25', 'Etiqueta 40 × 25 mm', 40, 25], ['60x40', 'Etiqueta 60 × 40 mm', 60, 40], ['a4', 'Hoja A4 / Carta (muchas por hoja)', 63, 36]];
function labelPrice(it) {
  return it.onSale && num(it.salePrice) > 0 ? `<s>${money(it.price)}</s>${money(it.salePrice)}` : money(it.price);
}
function labelHtml(it, o) {
  return `<div class="label sz-${o.size}">
    ${o.store ? `<div class="l-store">${esc(S.settings.storeName)}</div>` : ''}
    ${o.name ? `<div class="l-name">${esc(it.name)}${it.size ? ' · ' + esc(it.size) : ''}</div>` : ''}
    ${o.mode === 'barcode' ? `<div class="l-bc">${barcodeSvg(it.code)}</div><div class="l-code">${esc(it.code)}</div>` : `<div class="l-bigcode">${esc(it.code)}</div>`}
    ${o.price ? `<div class="l-price">${labelPrice(it)}</div>` : ''}
  </div>`;
}
function printDialog(ids) {
  const items = ids.map(id => S.items.find(i => i.id === id)).filter(Boolean);
  if (!items.length) return toast('No hay prendas para imprimir');
  const o = { ...S.settings.labelOpts };
  const m = openModal(`${sheetHead(`Etiquetas (${items.length})`)}
  <div class="sheet-body">
    <div class="label-preview" id="l-prev"></div>
    <label>Tamaño<select id="l-size">${LABEL_SIZES.map(([k, l]) => `<option value="${k}" ${o.size === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Tipo de código</label>
    <div class="seg" id="l-mode"><button type="button" data-m="barcode" class="${o.mode === 'barcode' ? 'on' : ''}">Código de barras</button><button type="button" data-m="text" class="${o.mode === 'text' ? 'on' : ''}">Solo código (texto grande)</button></div>
    <label class="switch-row">Mostrar precio <input type="checkbox" id="l-price" ${o.price ? 'checked' : ''}></label>
    <label class="switch-row">Mostrar nombre y talla <input type="checkbox" id="l-name" ${o.name ? 'checked' : ''}></label>
    <label class="switch-row">Mostrar nombre de la tienda <input type="checkbox" id="l-store" ${o.store ? 'checked' : ''}></label>
    <label>Copias de cada etiqueta${numInput('l-copies', o.copies, '1', 'inputmode="numeric"')}</label>
    <div class="btn-col">
      <button class="btn primary big" id="l-print">${ICON.print} Imprimir (AirPrint)</button>
      <button class="btn" id="l-img">${ICON.share} Guardar como imagen (para impresora de etiquetas Bluetooth)</button>
    </div>
    <p class="hint">Con impresoras de etiquetas que usan su propia app (Bluetooth), guarda las etiquetas como imagen y ábrelas desde esa app.</p>
  </div>`);
  const g = s => $(s, m);
  const read = () => {
    o.size = g('#l-size').value; o.price = g('#l-price').checked; o.name = g('#l-name').checked; o.store = g('#l-store').checked;
    o.copies = Math.min(20, Math.max(1, Math.floor(num(g('#l-copies').value)) || 1));
  };
  const prev = () => {
    read();
    g('#l-prev').innerHTML = labelHtml(items[0], o);
    const l = $('.label', g('#l-prev')), w = g('#l-prev').clientWidth - 20;
    const s = Math.min(2.2, w / l.offsetWidth);
    l.style.transform = `scale(${s})`;
    g('#l-prev').style.height = l.offsetHeight * s + 30 + 'px';
  };
  g('.sheet-body').addEventListener('input', prev);
  g('.sheet-body').addEventListener('change', prev);
  g('#l-mode').addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    o.mode = b.dataset.m; $$('#l-mode button', m).forEach(x => x.classList.toggle('on', x === b)); prev();
  });
  requestAnimationFrame(prev);
  const remember = async () => { read(); S.settings.labelOpts = { ...o }; await saveSettings(); };
  g('#l-print').addEventListener('click', async () => {
    await remember();
    const size = LABEL_SIZES.find(x => x[0] === o.size);
    const pa = $('#print-area');
    pa.className = 'pa-' + o.size;
    pa.innerHTML = items.map(it => labelHtml(it, o).repeat(o.copies)).join('');
    $('#page-style').textContent = o.size === 'a4' ? '@page { size: auto; margin: 8mm; }' : `@page { size: ${size[2]}mm ${size[3]}mm; margin: 0; }`;
    setTimeout(() => window.print(), 80);
  });
  g('#l-img').addEventListener('click', async () => {
    await remember();
    const size = LABEL_SIZES.find(x => x[0] === o.size);
    const files = [];
    for (const it of items) {
      const blob = await new Promise(r => labelCanvas(it, o, size[2], size[3]).toBlob(r, 'image/png'));
      files.push(new File([blob], `etiqueta-${it.code}.png`, { type: 'image/png' }));
    }
    await shareFiles(files, 'Etiquetas');
  });
}
/** Dibuja una etiqueta como imagen (12 píxeles por mm ≈ 300 dpi). */
function labelCanvas(it, o, wmm, hmm) {
  const k = 12, W = wmm * k, H = hmm * k, pad = 2 * k;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'top';
  const font = (pt, w = 400, mono = false) => { g.font = `${w} ${pt * k * 0.3528}px ${mono ? 'Menlo, Consolas, monospace' : '-apple-system, Helvetica, Arial, sans-serif'}`; return pt * k * 0.3528 * 1.15; };
  const fit = t => { let s = t; while (s.length > 1 && g.measureText(s).width > W - 2 * pad) s = s.slice(0, -2) + '…'; return s; };
  const big = wmm >= 60 ? 1.25 : wmm <= 40 ? 0.85 : 1;
  const lines = [];
  if (o.store) lines.push({ t: S.settings.storeName.toUpperCase(), pt: 5.5 * big, w: 400 });
  if (o.name) lines.push({ t: it.name + (it.size ? ' · ' + it.size : ''), pt: 7 * big, w: 600 });
  const bottom = [];
  if (o.mode === 'barcode') bottom.push({ t: it.code, pt: 6.5 * big, w: 600, mono: true });
  const priceTxt = money(effPrice(it));
  if (o.price) bottom.push({ t: priceTxt, pt: 10.5 * big, w: 800 });
  let y = 1.4 * k;
  for (const l of lines) { const h = font(l.pt, l.w, l.mono); g.fillText(fit(l.t), W / 2, y); y += h; }
  let yb = H - 1.4 * k;
  const bottomH = bottom.reduce((a, l) => a + font(l.pt, l.w, l.mono), 0);
  yb -= bottomH;
  let yy = yb;
  for (const l of bottom) { const h = font(l.pt, l.w, l.mono); g.fillText(fit(l.t), W / 2, yy); yy += h; }
  const top = y + 0.6 * k, bot = yb - 0.4 * k;
  if (o.mode === 'barcode') {
    let ws; try { ws = Code128.widths(it.code); } catch { ws = []; }
    const total = ws.reduce((a, b) => a + b, 0) + 20;
    const mod = Math.max(1, Math.floor((W - 2 * k) / total));
    let x = Math.round((W - (total - 20) * mod) / 2);
    ws.forEach((n, i) => { if (i % 2 === 0) g.fillRect(x, top, n * mod, Math.max(k * 4, bot - top)); x += n * mod; });
  } else {
    font(15 * big, 800, true);
    g.textBaseline = 'middle'; g.fillText(fit(it.code), W / 2, (top + bot) / 2);
  }
  return c;
}
async function shareFiles(files, title) {
  try {
    if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, title }); return true; }
  } catch (e) { if (e.name === 'AbortError') return false; }
  for (const f of files) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  return true;
}

/* =========================================================
   Vista: Más (ajustes, reportes, respaldo)
   ========================================================= */
function vAjustes() {
  const st = S.settings;
  return `
  <section class="card"><h3>Apariencia</h3>
    <label>Color de la app</label>
    <div class="swatches">${Object.entries(THEMES).map(([k, t]) => `<button class="swatch ${st.theme === k ? 'on' : ''}" data-act="setTheme" data-t="${k}" style="--sw1:${t.g1};--sw2:${t.g2}" aria-label="${t.name}"><span></span><small>${t.name}</small></button>`).join('')}</div>
    <label>Modo</label>
    <div class="seg">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, l]) => `<button data-act="setMode" data-m="${k}" class="${st.appearance === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  </section>
  <section class="card"><h3>Respaldo de tus datos</h3>
    <p class="hint">Tus datos se guardan solo en este teléfono. Exporta una copia cada semana y guárdala en Archivos / iCloud Drive o envíatela por WhatsApp o correo. Si cambias de teléfono, la importas y listo.</p>
    <p class="muted">Última copia: <b>${st.lastBackup ? fmtDate(st.lastBackup) : 'nunca'}</b> · ${plural(S.items.length, 'prenda', 'prendas')}, ${plural(S.sales.length, 'venta', 'ventas')}, ${plural(S.fardos.length, 'fardo', 'fardos')}</p>
    <div class="btn-row"><button class="btn primary" data-act="exportData">${ICON.share} Exportar copia</button><button class="btn" data-act="importData">Importar copia</button></div>
    <input type="file" id="imp-file" accept="application/json,.json" hidden>
  </section>
  <section class="card"><h3>Mi tienda</h3>
    <label>Nombre de la tienda<input id="s-name" value="${esc(st.storeName)}" autocomplete="off"></label>
    <div class="grid2">
      <label>Símbolo de moneda<input id="s-cur" value="${esc(st.currency)}" autocomplete="off"></label>
      <label>Decimales<select id="s-dec"><option value="0" ${!+st.decimals ? 'selected' : ''}>Sin decimales</option><option value="2" ${+st.decimals ? 'selected' : ''}>Con 2 decimales</option></select></label>
    </div>
    <label>Formato de números<select id="s-fmt"><option value="eu" ${st.numFmt !== 'us' ? 'selected' : ''}>1.234.567,50</option><option value="us" ${st.numFmt === 'us' ? 'selected' : ''}>1,234,567.50</option></select></label>
    <div class="grid2">
      <label>“Nuevo ingreso” hasta (días)<input id="s-new" inputmode="numeric" value="${esc(st.newDays)}"></label>
      <label>Alerta “sin vender” desde (días)<input id="s-old" inputmode="numeric" value="${esc(st.oldDays)}"></label>
    </div>
    <label>Letras al inicio de los códigos<input id="s-prefix" value="${esc(st.codePrefix)}" maxlength="4" autocapitalize="characters" autocomplete="off"></label>
    <p class="hint">Próximo código automático: <b class="mono">${genCode()}</b></p>
    <div class="btn-row"><button class="btn primary" data-act="saveSettings">Guardar</button></div>
  </section>
  <section class="card"><h3>Instalar en el iPhone</h3>
    <ol class="steps"><li>Abre la dirección de la app en <b>Safari</b>.</li><li>Toca el botón <b>Compartir</b> (cuadrado con flecha hacia arriba).</li><li>Elige <b>“Agregar a pantalla de inicio”</b> y toca <b>Agregar</b>.</li><li>Abre “Mi Tienda” desde el ícono. Funciona sin internet.</li></ol>
  </section>
  <section class="card"><h3>Zona de peligro</h3>
    <p class="hint">Borra todas las prendas, ventas y fardos de este teléfono. Exporta una copia antes.</p>
    <button class="btn danger" data-act="wipe">Borrar todos los datos</button>
  </section>
  <p class="muted center">Mi Tienda · versión 2.0</p>`;
}
AFTER.ajustes = () => {

  $('#imp-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { return toast('Ese archivo no es una copia válida'); }
    if (!data || data.app !== 'mi-tienda' || !Array.isArray(data.items)) return toast('Ese archivo no es una copia de Mi Tienda');
    if (!await ask(`La copia tiene ${plural(data.items.length, 'prenda', 'prendas')} y ${plural((data.sales || []).length, 'venta', 'ventas')}. <b>Reemplazará</b> todo lo que hay ahora en este teléfono. ¿Continuar?`, { ok: 'Importar', danger: true })) return;
    await replaceAll(data);
    toast('Copia importada');
  });
};
async function replaceAll(data) {
  for (const st of ['items', 'fardos', 'sales', 'kv']) await idb(st, 'readwrite', s => s.clear());
  S.items = []; S.fardos = []; S.sales = [];
  for (const it of data.items || []) await put('items', it);
  for (const f of data.fardos || []) await put('fardos', f);
  for (const s of data.sales || []) await put('sales', s);
  S.settings = { ...DEFAULTS, ...(data.settings || {}), labelOpts: { ...DEFAULTS.labelOpts, ...((data.settings || {}).labelOpts || {}) } };
  await saveSettings();
  UI.cart = []; UI.selected.clear(); applyTheme();
  render();
}
async function exportData() {
  const data = JSON.stringify({ app: 'mi-tienda', version: 1, exportedAt: new Date().toISOString(), settings: S.settings, items: S.items, fardos: S.fardos, sales: S.sales });
  const name = `respaldo-${cleanCode(S.settings.storeName).toLowerCase() || 'tienda'}-${today()}.json`;
  const ok = await shareFiles([new File([data], name, { type: 'application/json' })], 'Respaldo Mi Tienda');
  if (!ok) return;
  S.settings.lastBackup = today();
  await saveSettings();
  render();
  toast('Copia exportada');
}
async function saveSettingsForm() {
  const st = S.settings;
  const nd = Math.max(1, Math.floor(num($('#s-new').value)) || DEFAULTS.newDays);
  const od = Math.max(2, Math.floor(num($('#s-old').value)) || DEFAULTS.oldDays);
  if (od <= nd) return toast('Los días de alerta deben ser más que los de “nuevo ingreso”');
  st.storeName = $('#s-name').value.trim() || 'Mi Tienda';
  st.currency = $('#s-cur').value.trim();
  st.decimals = +$('#s-dec').value;
  st.numFmt = $('#s-fmt').value;
  st.newDays = nd; st.oldDays = od;
  const pre = cleanCode($('#s-prefix').value).slice(0, 4);
  if (pre !== st.codePrefix) { st.codePrefix = pre; st.nextCode = 1; }
  await saveSettings();
  render();
  toast('Ajustes guardados');
}
async function wipe() {
  if (!await ask('¿Borrar <b>todas</b> las prendas, ventas y fardos? No se puede deshacer.', { ok: 'Continuar', danger: true })) return;
  if (!await ask('¿Seguro? Si no tienes una copia exportada, perderás todo.', { ok: 'Sí, borrar todo', danger: true })) return;
  await replaceAll({ items: [], fardos: [], sales: [], settings: { ...S.settings, nextCode: 1, lastBackup: '' } });
  toast('Datos borrados');
}

/* =========================================================
   Acciones (botones con data-act)
   ========================================================= */
const ACT = {
  newItem: () => itemForm(),
  openItem: el => openItem(el.dataset.id),
  addCart: el => { if (addToCart(S.items.find(i => i.id === el.dataset.id))) render(); },
  goSell: () => go('vender'),
  goReportes: () => go('reportes'),
  goAjustes: () => go('ajustes'),
  rpMode: el => { RP.mode = el.dataset.m; const n = new Date(); if (RP.mode === 'mes' && RP.y === n.getFullYear()) RP.m = n.getMonth(); render(); },
  rpNav: el => {
    const d = +el.dataset.d;
    if (RP.mode === 'año') RP.y += d;
    else { RP.m += d; if (RP.m < 0) { RP.m = 11; RP.y--; } if (RP.m > 11) { RP.m = 0; RP.y++; } }
    render();
  },
  rpCat: el => { RP.catMetric = el.dataset.m; render(); },
  setTheme: async el => { S.settings.theme = el.dataset.t; applyTheme(); await saveSettings(); render(); },
  setMode: async el => { S.settings.appearance = el.dataset.m; applyTheme(); await saveSettings(); render(); },
  newFardo: () => fardoForm(),
  openFardo: el => openFardo(el.dataset.id),
  invFilter: el => { UI.invFilter = el.dataset.f; closeAll(); if (UI.view !== 'inventario') go('inventario'); else render(); },
  toggleSelect: () => { UI.selecting = !UI.selecting; UI.selected.clear(); render(); },
  pick: el => { const id = el.dataset.id; if (UI.selected.has(id)) UI.selected.delete(id); else UI.selected.add(id); renderInvList(); },
  selectAll: () => {
    const arr = invItems(), all = arr.length && arr.every(i => UI.selected.has(i.id));
    arr.forEach(i => (all ? UI.selected.delete(i.id) : UI.selected.add(i.id)));
    renderInvList();
  },
  printSelected: () => (UI.selected.size ? printDialog([...UI.selected]) : toast('Toca las prendas que quieres etiquetar')),
  offerSelected: () => (UI.selected.size ? offerDialog([...UI.selected], () => { UI.selecting = false; UI.selected.clear(); render(); }) : toast('Toca las prendas que quieres poner en oferta')),
  bulkOffer: () => offerDialog(oldItems().map(i => i.id)),
  scanInv: async () => {
    const c = await scan(); if (!c) return;
    const it = findByCode(c);
    if (it) openItem(it.id);
    else if (await ask(`No hay ninguna prenda con el código <b class="mono">${esc(cleanCode(c))}</b>. ¿Crear una nueva con ese código?`, { ok: 'Crear prenda' })) itemForm(null, { code: c });
  },
  scanSell: async () => {
    const c = await scan(); if (!c) return;
    const it = findByCode(c);
    if (!it) return toast('No se encontró el código ' + cleanCode(c));
    if (addToCart(it)) render();
  },
  rmLine: el => { UI.cart.splice(+el.dataset.i, 1); render(); },
  clearCart: () => { UI.cart = []; render(); },
  pay: el => { UI.pay = el.dataset.p; $$('#pay button').forEach(b => b.classList.toggle('on', b === el)); },
  checkout: () => checkout(),
  openSale: el => openSale(el.dataset.id),
  saveSettings: () => saveSettingsForm(),
  exportData: () => exportData(),
  importData: () => $('#imp-file').click(),
  wipe: () => wipe()
};
document.addEventListener('click', e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { if (UI.view === tab.dataset.tab) window.scrollTo({ top: 0, behavior: 'smooth' }); else go(tab.dataset.tab); return; }
  const el = e.target.closest('[data-act]');
  if (!el || !ACT[el.dataset.act]) return;
  e.preventDefault();
  Promise.resolve(ACT[el.dataset.act](el, e)).catch(err => { console.error(err); toast('Error: ' + err.message); });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && modals.length) closeModal(); });

const VIEWS = { inicio: vInicio, inventario: vInventario, vender: vVender, fardos: vFardos, reportes: vReportes, ajustes: vAjustes };
AFTER.reportes = () => requestAnimationFrame(drawCharts);
$('#tb-btn').addEventListener('click', () => (UI.view === 'ajustes' ? go(UI.prevView || 'inicio') : go('ajustes')));

/* =========================================================
   Inicio de la app
   ========================================================= */
(async function start() {
  $('#tabs').innerHTML = TABS.map(([k, l, i]) => `<button data-tab="${k}">${i}<span>${l}</span></button>`).join('');
  try {
    await loadAll();
    applyTheme();
  } catch (e) {
    $('#view').innerHTML = empty('No se pudo abrir la base de datos de este navegador: ' + esc(e.message));
    return;
  }
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Al volver a la app otro día, recalcular días y alertas.
  let lastDay = today();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastDay) { lastDay = today(); if (!modals.length) render(); } });
})();
