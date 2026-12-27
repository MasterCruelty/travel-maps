'use strict';

// ---------- Tema ----------
// 'auto' segue il dispositivo. Il tema giusto è già applicato da uno script in
// testa alla pagina, prima che si veda; qui si aggiorna quando cambia.
const systemDark = matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const pref = store.get('pi_theme', 'auto');
  const dark = pref === 'dark' || (pref !== 'light' && systemDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('theme-color').content = dark ? '#10171f' : '#efe7d6';
  for (const b of $('theme-opts').children) b.setAttribute('aria-pressed', String(b.dataset.theme === pref));
}

function setTheme(pref) {
  store.set('pi_theme', pref);
  applyTheme();
}

// ---------- Mappe senza rete ----------
const mapFiles = (key) => [MAPS[key].file, calendarFile(key), MAPS[key].facts, ...(MAPS[key].detail ? [`data/detail/${key}.json`] : [])];
const offlineFiles = () => Object.keys(MAPS).flatMap(mapFiles).map(versioned);
const canCache = () => 'caches' in window && 'serviceWorker' in navigator;

async function renderOffline() {
  const btn = $('btn-offline'), note = $('offline-note');
  btn.hidden = !canCache();
  if (btn.hidden) { note.textContent = 'Questo browser non permette di salvare le mappe.'; return; }
  const cache = await caches.open(OFFLINE_CACHE);
  const files = offlineFiles();
  const have = (await Promise.all(files.map(f => cache.match(f)))).filter(Boolean).length;
  const all = have === files.length;
  btn.disabled = all;
  btn.textContent = all ? 'Tutte le mappe sono salvate' : 'Scarica tutte le mappe';
  note.textContent = all ? 'Puoi giocare senza rete su ogni mappa.' : 'Circa 3 MB. Senza questo passaggio, offline restano le mappe che hai già aperto.';
}

async function downloadOffline() {
  const btn = $('btn-offline');
  btn.disabled = true;
  const cache = await caches.open(OFFLINE_CACHE);
  const files = offlineFiles();
  let done = 0, failed = 0;
  for (const f of files) {
    try { if (!await cache.match(f)) await cache.add(f); } catch { failed++; }
    btn.textContent = `Scarico… ${++done} di ${files.length}`;
  }
  await renderOffline();
  if (failed) $('offline-note').textContent = `Non sono riuscito a scaricare ${failed} file: controlla la connessione e riprova.`;
}

// ---------- Copia dei progressi ----------
// Partite, statistiche e traguardi stanno solo in questo browser: il file serve
// a conservarli o a portarli su un altro dispositivo.
const isOwnKey = (k) => k.startsWith('pi_');

function exportProgress() {
  const data = Object.fromEntries(store.keys().filter(isOwnKey).sort().map(k => [k, store.get(k, null)]));
  const blob = new Blob([JSON.stringify({ gioco: GAME_TITLE, formato: 1, dati: data }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'travel-maps-progressi.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

let pendingImport = null;

async function readImport(file) {
  const note = $('import-note');
  pendingImport = null;
  $('btn-import-ok').hidden = true;
  note.hidden = false;
  try {
    const { gioco, formato, dati } = JSON.parse(await file.text());
    if (gioco !== GAME_TITLE || formato !== 1 || !dati || typeof dati !== 'object') throw new Error();
    const keys = Object.keys(dati).filter(isOwnKey);
    if (!keys.length) throw new Error();
    pendingImport = Object.fromEntries(keys.map(k => [k, dati[k]]));
    note.textContent = 'I progressi salvati qui saranno sostituiti da quelli del file.';
    $('btn-import-ok').hidden = false;
  } catch {
    note.textContent = 'Questo file non contiene progressi di Travel Maps.';
  }
}

function applyImport() {
  if (!pendingImport) return;
  store.keys().filter(isOwnKey).forEach(k => store.remove(k));
  for (const [k, v] of Object.entries(pendingImport)) store.set(k, v);
  location.reload();
}

function openSettings() {
  $('import-note').hidden = true;
  $('btn-import-ok').hidden = true;
  applyTheme();
  renderOffline();
  openModal('settings-modal');
}
