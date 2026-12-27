'use strict';

// Indirizzo di un file con la sua versione (vedi js/versions.js).
const versioned = (url) => FILE_VERSIONS[url] ? `${url}?v=${FILE_VERSIONS[url]}` : url;

// Icona dallo sprite SVG di index.html.
const ic = (name) => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;

const EMOJI = { 'g-ok': '🟩', 'g-near': '🟧', 'g-far': '🟥', 'g-none': '⬛', hint: '💡' };
const DAILY_EPOCH = new Date(2024, 0, 1);
const REDUCED_MOTION = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Stato ----------
let mapKey = DEFAULT_MAP;
let MAP = MAPS[DEFAULT_MAP];
let DATA = null;
let NB_FULL = {};              // id -> [id confinanti]
let NB = {};                   // come NB_FULL, senza le aree vietate nella partita
let BAN = new Set();           // aree in cui la partita vieta di passare
let CALENDAR = null;           // quotidiani e viaggi già fissati (data/calendar/)
let SIGLAS = [];
let NAME_INDEX = {};           // testo normalizzato -> id (corrispondenze esatte)
let SEARCH_KEYS = [];          // [{sigla, key}] per l'autocompletamento
const dataCache = {};
const calendarCache = {};
const factsCache = {};
const bandsCache = {};

let game = null;
let view = null;               // viewBox corrente [x, y, w, h]
let showAll = false;           // vista della mappa intera invece dello zoom sulla partita
let countdownTimer = null;

const $ = (id) => document.getElementById(id);
const statsKey = () => MAP.storagePrefix + 'stats_v1';
const dailyPrefix = () => MAP.storagePrefix + 'daily_';
const resultsKey = () => MAP.storagePrefix + 'results_v1';   // esito di ogni quotidiano giocato
const recordKey = (m = MAP) => m.storagePrefix + 'record_v1'; // traguardi e aree visitate

// ---------- Utilità ----------
// Minuscolo, senza accenti né apostrofi: "L'Aquila" -> "laquila", "Forlì" -> "forli".
function norm(s) {
  return s.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/['’‘`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Variante con l'apostrofo trattato come spazio: "L'Aquila" -> "l aquila".
function normSpaced(s) {
  return norm(s.replace(/['’‘`]/g, ' '));
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage non disponibile */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* idem */ } },
  keys() { try { return Object.keys(localStorage); } catch { return []; } },
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Indice del giorno secondo il fuso orario locale: il puzzle cambia a mezzanotte.
function dayNumber(d) {
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
}

function dailyId() {
  return dayNumber(new Date()) - dayNumber(DAILY_EPOCH) + 1;
}

// Il giorno del puzzle numero id (il n. 1 è il primo gennaio 2024).
const dateOfId = (id) => new Date(DAILY_EPOCH.getFullYear(), DAILY_EPOCH.getMonth(), DAILY_EPOCH.getDate() + id - 1);
const idOfDate = (d) => dayNumber(d) - dayNumber(DAILY_EPOCH) + 1;
const isDailyLike = () => game.mode === 'daily' || game.mode === 'archive';

function area(sig) { return DATA.areas[sig]; }

function shortName(sig) {
  return area(sig).name.split('/')[0];
}

// ---------- URL ----------
function mapFromUrl() {
  const key = new URLSearchParams(location.search).get('mappa');
  return MAPS[key] ? key : DEFAULT_MAP;
}

function urlFor(params = {}) {
  const q = new URLSearchParams();
  if (mapKey !== DEFAULT_MAP) q.set('mappa', mapKey);
  for (const [k, v] of Object.entries(params)) q.set(k, v);
  const s = q.toString();
  return location.pathname + (s ? '?' + s : '');
}

function syncUrl(params) {
  const next = urlFor(params);
  if (next !== location.pathname + location.search) history.replaceState(null, '', next);
}

// ---------- Grafo ----------
function bfs(src, nb = NB) {
  const dist = { [src]: 0 };
  const q = [src];
  for (let i = 0; i < q.length; i++) {
    const u = q[i];
    for (const v of nb[u]) {
      if (dist[v] === undefined) { dist[v] = dist[u] + 1; q.push(v); }
    }
  }
  return dist;
}

function shortestPath(a, b) {
  const prev = { [a]: null };
  const q = [a];
  for (let i = 0; i < q.length && prev[b] === undefined; i++) {
    for (const v of NB[q[i]]) {
      if (prev[v] === undefined) { prev[v] = q[i]; q.push(v); }
    }
  }
  const path = [];
  for (let c = b; c != null; c = prev[c]) path.unshift(c);
  return path;
}

// I tratti della partita: partenza → arrivo, oppure partenza → tappa → arrivo.
function legs() {
  const { start, end, via, distStart, distEnd, distVia } = game;
  return via ? [[start, via, distStart, distVia], [via, end, distVia, distEnd]]
             : [[start, end, distStart, distEnd]];
}

// Tra i percorsi più corti da a a b, quello che passa per più aree già
// indovinate, così prosegue ciò che il giocatore ha fatto.
function legPath(a, b, distA, distB, owned) {
  const len = distA[b];
  const best = { [a]: { score: 0, prev: null } };
  let layer = [a];
  for (let d = 1; d <= len && layer.length; d++) {
    const next = new Set();
    for (const u of layer) {
      for (const v of NB[u]) {
        if (distA[v] !== d || distB[v] !== len - d) continue;
        const score = best[u].score + (owned.has(v) ? 1 : 0);
        if (!best[v] || score > best[v].score) best[v] = { score, prev: u };
        next.add(v);
      }
    }
    layer = [...next];
  }
  if (!best[b]) return shortestPath(a, b);
  const path = [];
  for (let c = b; c != null; c = best[c].prev) path.unshift(c);
  return path;
}

// Il percorso ideale da mostrare a fine partita, tappa compresa.
function idealPath() {
  const owned = ownedSet();
  const path = [];
  for (const [a, b, da, db] of legs()) path.push(...legPath(a, b, da, db, owned).slice(path.length ? 1 : 0));
  return path;
}

function connected(a, b, allowed) {
  const seen = new Set([a]);
  const q = [a];
  for (let i = 0; i < q.length; i++) {
    for (const v of NB[q[i]]) {
      if (v === b) return true;
      if (!seen.has(v) && allowed.has(v)) { seen.add(v); q.push(v); }
    }
  }
  return false;
}

// Il modo più economico per completare il percorso partendo da ciò che il
// giocatore ha già inserito: attraversare un'area già nota costa 0,
// qualsiasi altra costa 1 (BFS 0-1).
// Con la tappa si completa un tratto alla volta.
// Restituisce [{sig, from}]: le aree mancanti e l'area da cui ci si arriva.
function bestCompletion() {
  const owned = ownedSet();
  const out = [];
  for (const [a, b] of legs()) {
    const cost = { [a]: 0 };
    const prev = { [a]: null };
    const dq = [a];
    while (dq.length) {
      const u = dq.shift();
      for (const v of NB[u]) {
        const w = owned.has(v) ? 0 : 1;
        if (cost[v] === undefined || cost[u] + w < cost[v]) {
          cost[v] = cost[u] + w;
          prev[v] = u;
          if (w) dq.push(v); else dq.unshift(v);
        }
      }
    }
    const path = [];
    for (let c = b; c != null; c = prev[c]) path.unshift(c);
    path.forEach((s, i) => {
      if (!owned.has(s)) { out.push({ sig: s, from: path[i - 1] }); owned.add(s); }
    });
  }
  return out;
}

// Stima del diametro della mappa (il tragitto più lungo possibile) con
// qualche doppia visita in ampiezza: basta per dividere le durate.
function estimateDiameter() {
  let best = 0;
  for (let i = 0; i < 8; i++) {
    let src = SIGLAS[Math.floor(i * SIGLAS.length / 8)];
    for (let k = 0; k < 2; k++) {
      const dist = bfs(src, NB_FULL);
      for (const s in dist) if (dist[s] > (dist[src] || 0)) src = s;
      best = Math.max(best, dist[src]);
    }
  }
  return best;
}

// Durate dell'allenamento: intervalli di distanza tra partenza e arrivo.
const lengthBands = () => practicePrefs().cont ? MAP.continentLengths : mapBands();

function mapBands() {
  if (!bandsCache[mapKey]) {
    let bands = MAP.lengths;
    if (!bands) {
      const diam = estimateDiameter();
      const lo = MAP.minDist;
      const hi = Math.max(lo + 2, isFinite(MAP.maxDist) ? Math.min(diam, Math.round(MAP.maxDist * 1.5)) : diam);
      const d = hi - lo;
      const b1 = lo + Math.floor(d / 3), b2 = lo + Math.floor(2 * d / 3);
      bands = { short: [lo, b1], mid: [b1 + 1, b2], long: [b2 + 1, hi] };
    }
    bandsCache[mapKey] = { any: [MAP.minDist, MAP.maxDist], ...bands };
  }
  return bandsCache[mapKey];
}

// ---------- Divieti di transito ----------
// Il divieto è indicato da un'area; dove il gioco usa le regioni vale per tutta
// la sua nazione.
const banSet = (sig) => new Set(!sig ? [] : MAP.banGroup ? SIGLAS.filter(s => area(s).group === area(sig).group) : [sig]);
const banName = (sig) => MAP.banGroup ? area(sig).group : area(sig).name;

function setBan(sig) {
  BAN = banSet(sig);
  if (!BAN.size) { NB = NB_FULL; return; }
  NB = {};
  for (const s of SIGLAS) NB[s] = BAN.has(s) ? [] : NB_FULL[s].filter(n => !BAN.has(n));
}

// Un'area accorpata da una riforma (es. Hedmark in Innlandet) porta alla nuova.
const canon = (sig) => (DATA.renamed && DATA.renamed[sig]) || sig;

// ---------- Dati ----------
async function fetchJson(url) {
  const res = await fetch(versioned(url));
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

const calendarFile = (key) => `data/calendar/${key}.json`;

async function loadData(key) {
  if (!dataCache[key]) {
    [dataCache[key], calendarCache[key]] = await Promise.all([fetchJson(MAPS[key].file), fetchJson(calendarFile(key))]);
  }
  mapKey = key;
  MAP = MAPS[key];
  DATA = dataCache[key];
  CALENDAR = calendarCache[key];
  NB_FULL = {};
  SIGLAS = [];
  NAME_INDEX = {};
  SEARCH_KEYS = [];
  for (const sig in DATA.areas) {
    NB_FULL[sig] = DATA.areas[sig].neighbors.slice();
    SIGLAS.push(sig);
  }
  for (const [a, b] of DATA.links) {
    if (!NB_FULL[a].includes(b)) NB_FULL[a].push(b);
    if (!NB_FULL[b].includes(a)) NB_FULL[b].push(a);
  }
  setBan(null);
  for (const sig of SIGLAS) {
    const p = area(sig);
    const names = [p.name, ...p.name.split('/'), ...(MAP.aliases[sig] || []), ...(p.aliases || [])];
    const keys = new Set([...names.map(norm), ...names.map(normSpaced)]);
    for (const k of keys) {
      if (!k) continue;
      NAME_INDEX[k] = sig;
      SEARCH_KEYS.push({ sigla: sig, key: k });
    }
    if (MAP.codes) NAME_INDEX[norm(sig)] = sig;
  }
}
