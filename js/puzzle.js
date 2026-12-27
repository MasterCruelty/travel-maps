'use strict';

// ---------- Puzzle ----------
const oneOf = (list, rng) => list[Math.floor(rng() * list.length)];

// Un'area a caso. Con le regioni del mondo si sceglie prima la nazione, con un
// peso pari alla radice del numero di regioni: la Thailandia, divisa in 77, non
// esce 77 volte più spesso di uno stato intero.
function pickArea(list, rng) {
  if (!MAP.balanced) return oneOf(list, rng);
  const groups = new Map();
  for (const s of list) {
    const g = area(s).group;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(s);
  }
  const all = [...groups.values()];
  let r = rng() * all.reduce((sum, g) => sum + Math.sqrt(g.length), 0);
  for (const g of all) {
    r -= Math.sqrt(g.length);
    if (r <= 0) return oneOf(g, rng);
  }
  return oneOf(list, rng);
}

function pickPuzzle(rng, [lo, hi] = [MAP.minDist, MAP.maxDist], pool = SIGLAS) {
  for (let tries = 0; tries < 200; tries++) {
    const start = pickArea(pool, rng);
    const dist = bfs(start);
    const candidates = pool.filter(s => dist[s] >= lo && dist[s] <= hi);
    if (candidates.length) return { start, end: pickArea(candidates, rng) };
  }
  if (pool !== SIGLAS || lo !== MAP.minDist || hi !== MAP.maxDist) return pickPuzzle(rng);
  throw new Error('nessun puzzle valido');
}

// Il puzzle di un giorno non ancora fissato nel calendario. Con pochi Länder le
// tratte semplici si ripeterebbero: lì c'è sempre una tappa o un divieto.
function pickDaily(rng) {
  if (!MAP.dailyTwist) return pickPuzzle(rng);
  for (;;) {
    const p = pickPuzzle(rng, [2, 6]);
    const via = rng() < .5;
    const extra = via ? { via: pickVia(p.start, p.end, rng, bfs(p.start), bfs(p.end), 1) } : { ban: pickBan(p.start, p.end, rng) };
    if (extra.via || extra.ban) return { ...p, ...extra };
  }
}

// Una riga del calendario: "partenza arrivo", più la tappa o il divieto (con "-").
const puzzleLine = (p) => [p.start, p.end, p.via || (p.ban && '-' + p.ban)].filter(Boolean).join(' ');

const dailySeed = (id) => (dayNumber(DAILY_EPOCH) + id - 1) * 2654435761 % 2147483647 + MAP.seedOffset;

// Controlla partenza e arrivo; una tappa o un divieto che non reggono si ignorano.
function checkPuzzle(start, end, via, no) {
  if (!NB[start] || !NB[end] || start === end || NB[start].includes(end)) return null;
  const p = { start, end };
  if (NB[no]) {
    setBan(no);
    if (!BAN.has(start) && !BAN.has(end) && bfs(start)[end] !== undefined) p.ban = no;
    else setBan(null);
  }
  if (NB[via] && viaIsValid(start, end, via, bfs(start), bfs(end), bfs(via))) p.via = via;
  setBan(null);
  return p;
}

// I quotidiani sono scritti in data/calendar/, così correggere una mappa non
// cambia i puzzle già usciti. Oltre la fine del calendario si generano.
function dailyPuzzle(id) {
  const line = CALENDAR.daily[id - 1];
  if (line) {
    const [a, b, twist = ''] = line.split(' ');
    const isBan = twist.startsWith('-');
    const p = checkPuzzle(canon(a), canon(b), isBan ? '' : canon(twist), isBan ? canon(twist.slice(1)) : '');
    if (p) return p;
  }
  return pickDaily(mulberry32(dailySeed(id)));
}

// Una tappa vale se il modo più breve di toccare partenza, tappa e arrivo
// passa proprio dalla tappa: così i due tratti non si sovrappongono e il
// minimo di aree da nominare è certo.
function viaIsValid(start, end, via, dS, dE, dV) {
  if (!NB[via] || via === start || via === end || dS[via] === undefined || dE[via] === undefined) return false;
  const total = dS[via] + dE[via];
  for (const c of SIGLAS) {
    if (dS[c] !== undefined && dV[c] !== undefined && dE[c] !== undefined && dS[c] + dV[c] + dE[c] < total) return false;
  }
  return true;
}

// Una tappa che costringe a una deviazione vera, ma non enorme.
function pickVia(start, end, rng, dS, dE, longer = 2) {
  const dSE = dS[end];
  const cands = SIGLAS.filter(v => v !== start && v !== end && dS[v] >= 2 && dE[v] >= 2 &&
    dS[v] + dE[v] >= dSE + longer && dS[v] + dE[v] <= dSE + Math.max(4, dSE));
  for (let tries = 0; tries < 40 && cands.length; tries++) {
    const v = cands.splice(Math.floor(rng() * cands.length), 1)[0];
    const dV = bfs(v);
    if (viaIsValid(start, end, v, dS, dE, dV)) return v;
  }
  return null;
}

// Un divieto sul percorso più breve: costringe a un altro giro, non troppo lungo.
function pickBan(start, end, rng, max = 4) {
  const dS = bfs(start), dE = bfs(end), d = dS[end];
  const seen = new Set();
  const cands = SIGLAS.filter(s => {
    if (s === start || s === end || dS[s] + dE[s] !== d) return false;
    const name = banName(s);
    if (seen.has(name) || name === banName(start) || name === banName(end)) return false;
    seen.add(name);
    return true;
  });
  let found = null;
  for (let tries = 0; tries < 12 && cands.length && !found; tries++) {
    const s = cands.splice(Math.floor(rng() * cands.length), 1)[0];
    setBan(s);
    const nd = bfs(start)[end];
    if (nd > d && nd <= d + Math.max(max, d)) found = s;
  }
  setBan(null);
  return found;
}

// Tratta il cui percorso ideale può passare da un'area da ripassare: quelle
// sbagliate, o in mancanza quelle mai toccate.
function pickReview(rng, [lo, hi], pool = SIGLAS) {
  const r = loadRecord();
  const inPool = new Set(pool);
  const visited = new Set(r.visited);
  let weak = Object.keys(r.missed).filter(s => inPool.has(s)).flatMap(s => Array(r.missed[s]).fill(s));
  if (!weak.length) weak = pool.filter(s => !visited.has(s) && NB[s].length > 1);
  for (let tries = 0; tries < 40 && weak.length; tries++) {
    const w = oneOf(weak, rng);
    const dW = bfs(w);
    const starts = pool.filter(s => dW[s] >= 1 && dW[s] < hi);
    if (!starts.length) continue;
    const start = oneOf(starts, rng);
    const dS = bfs(start);
    const ends = pool.filter(s => dW[s] >= 1 && dS[s] === dS[w] + dW[s] && dS[s] >= lo && dS[s] <= hi);
    if (ends.length) return { start, end: oneOf(ends, rng), review: w };
  }
  return null;
}

// Una tratta indicata nell'indirizzo: ?da=…&a=… con tappa (via) e divieto (no) facoltativi.
function puzzleFromUrl() {
  const params = new URLSearchParams(location.search);
  const read = (k) => canon((params.get(k) || '').toUpperCase());
  const [start, end, via, no] = [read('da'), read('a'), read('via'), read('no')];
  return checkPuzzle(start, end, via, no);
}

// Numero del puzzle dell'archivio indicato nell'indirizzo (?giorno=123).
function dayFromUrl() {
  const n = Number(new URLSearchParams(location.search).get('giorno'));
  return Number.isInteger(n) && n >= 1 && n <= dailyId() ? n : null;
}

const fmtDay = (id) => dateOfId(id).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

// Preferenze dell'allenamento, comuni a tutte le mappe.
const practicePrefs = () => ({
  len: store.get('pi_len', 'any'), via: store.get('pi_via', false),
  ban: store.get('pi_ban', false), review: store.get('pi_review', false),
  cont: MAP.continents ? store.get('pi_cont', '') : '',
});

function randomPuzzle() {
  const rng = mulberry32((Math.random() * 2 ** 32) >>> 0);
  const prefs = practicePrefs();
  const band = lengthBands()[prefs.len] || lengthBands().any;
  const pool = prefs.cont ? SIGLAS.filter(s => area(s).continent === prefs.cont) : SIGLAS;
  let plain = null;
  for (let tries = 0; tries < 20; tries++) {
    const p = (prefs.review && pickReview(rng, band, pool)) || pickPuzzle(rng, band, pool);
    plain = plain || p;
    if (prefs.ban) {
      p.ban = pickBan(p.start, p.end, rng);
      if (!p.ban) continue;
    }
    if (prefs.via) {
      setBan(p.ban);
      p.via = pickVia(p.start, p.end, rng, bfs(p.start), bfs(p.end));
      setBan(null);
      if (!p.via) continue;
    }
    return p;
  }
  return plain;
}

// ---------- Viaggio settimanale ----------
// Sette tratte collegate, una nuova serie ogni lunedì: l'arrivo di una tratta è
// la partenza della successiva. Il viaggio n. 1 è quello del 21 dicembre 2026.
const TRIP_LEGS = 7;
const TRIP_EPOCH = new Date(2026, 11, 21);
const tripWeek = () => Math.max(1, Math.floor((dayNumber(new Date()) - dayNumber(TRIP_EPOCH)) / 7) + 1);

function pickTrip(rng) {
  const [lo, hi] = MAP.trip;
  for (let tries = 0; tries < 200; tries++) {
    const stops = [pickArea(SIGLAS, rng)];
    while (stops.length <= TRIP_LEGS) {
      const dist = bfs(stops[stops.length - 1]);
      const next = SIGLAS.filter(s => dist[s] >= lo && dist[s] <= hi && !stops.includes(s));
      if (!next.length) break;
      stops.push(pickArea(next, rng));
    }
    if (stops.length > TRIP_LEGS) return stops;
  }
  throw new Error('nessun viaggio valido');
}

function tripStops(week) {
  const line = CALENDAR.trips[week - 1];
  const stops = line ? line.split(' ').map(canon) : [];
  const ok = stops.length === TRIP_LEGS + 1 && stops.every((s, i) => NB_FULL[s] && (!i || (s !== stops[i - 1] && !NB_FULL[s].includes(stops[i - 1]))));
  return ok ? stops : pickTrip(mulberry32(week * 7919 + MAP.seedOffset));
}

// mode: 'daily' (oggi), 'archive' (un giorno passato), 'trip' (viaggio) o 'practice'.
function makeGame(mode, { fixed = null, id = null, leg = 0 } = {}) {
  let puzzle, label;
  setBan(null);
  if (mode === 'daily' || mode === 'archive') {
    id = mode === 'daily' ? dailyId() : id;
    puzzle = dailyPuzzle(id);
    label = mode === 'daily' ? 'Puzzle #' + id : `Puzzle #${id} · ${fmtDay(id)}`;
  } else if (mode === 'trip') {
    id = tripWeek();
    const stops = tripStops(id);
    puzzle = { start: stops[leg], end: stops[leg + 1] };
    label = `Viaggio #${id} · ${leg + 1}/${TRIP_LEGS}`;
  } else {
    puzzle = fixed || randomPuzzle();
    label = fixed ? 'Sfida' : 'Allenamento';
  }
  const via = puzzle.via || null;
  const ban = puzzle.ban || null;
  setBan(ban);
  const distStart = bfs(puzzle.start);
  const distEnd = bfs(puzzle.end);
  const distVia = via ? bfs(via) : null;
  const opt = via ? distStart[via] + distVia[puzzle.end] : distStart[puzzle.end];
  const needed = opt - (via ? 2 : 1);           // aree intermedie minime (la tappa è data)
  const extra = Math.max(MAP.extraMin, Math.round(needed * MAP.extraFactor));
  return {
    mode, id, label, leg,
    start: puzzle.start, end: puzzle.end, via, ban, opt, needed,
    review: puzzle.review || null,
    maxGuesses: needed + extra,
    distStart, distEnd, distVia,
    moves: [],              // [{sigla, type: 'guess'|'hint', color?}] in ordine cronologico
    compass: null,          // direzione mostrata adesso: {from, to}
    compassUses: 0,
    over: false, won: false, gaveUp: false,
  };
}

const guesses = () => game.moves.filter(m => m.type === 'guess');
const isGuessed = (sig) => game.moves.some(m => m.type === 'guess' && m.sigla === sig);
const isHinted = (sig) => game.moves.some(m => m.type === 'hint' && m.sigla === sig);
// Livello di aiuto ricevuto su un'area: 1 = contorno, 2 = anche le iniziali.
// I suggerimenti salvati dalla versione precedente rivelavano il nome: contano come 2.
const hintLevel = (sig) => Math.max(0, ...game.moves
  .filter(m => m.type === 'hint' && m.sigla === sig).map(m => m.level || 2));
// Il nome di un'area suggerita resta nascosto finché non la si indovina.
const nameHidden = (sig) => !game.over && isHinted(sig) && !isGuessed(sig);

// Iniziali di ogni parola e un trattino basso per ogni altra lettera:
// "Reggio nell'Emilia" -> "R_____ n___'E_____".
function initials(sig) {
  let out = '', prevLetter = false;
  for (const ch of area(sig).name.split('/')[0]) {
    const letter = /\p{L}/u.test(ch);
    out += !letter ? ch : prevLetter ? '_' : ch;
    prevLetter = letter;
  }
  return out;
}

// Le iniziali con una casella per ogni lettera mancante, così si contano.
function initialsHtml(sig) {
  const text = initials(sig);
  const body = [...text].map(ch => ch === '_' ? '<span class="blank"></span>'
    : ch === ' ' ? '<span class="gap"></span>' : esc(ch)).join('');
  return `<span class="initials" role="img" aria-label="${esc(text)}">${body}</span>`;
}
const remaining = () => game.maxGuesses - game.moves.length;
const overPar = () => game.moves.length - game.needed;

const endpoints = () => [game.start, game.end, ...(game.via ? [game.via] : [])];
const isEndpoint = (sig) => endpoints().includes(sig);

function ownedSet() {
  const set = new Set(endpoints());
  for (const m of guesses()) set.add(m.sigla);
  return set;
}

function revealedList() {
  const list = [...endpoints(), ...game.moves.map(m => m.sigla)];
  if (game.over) list.push(...idealPath());
  return [...new Set(list)];
}

// Di quanti confini un'area allunga il percorso ideale; undefined se non è
// collegata a partenza e arrivo (isole nel mondo).
// Con la tappa conta il tratto a cui l'area è più vicina.
function detourOf(sig) {
  if (game.distStart[sig] === undefined) return undefined;
  return Math.min(...legs().map(([a, b, da, db]) => da[sig] + db[sig] - da[b]));
}

function colorFor(sig) {
  const detour = detourOf(sig);
  if (detour === undefined) return 'g-none';
  return detour <= 0 ? 'g-ok' : detour <= 2 ? 'g-near' : 'g-far';
}

// Lo stesso esito in simbolo e in parole, per chi non distingue i colori.
function outcomeOf(sig) {
  const detour = detourOf(sig);
  if (detour === undefined) return { sym: '✕', text: 'nessun collegamento via terra' };
  if (detour <= 0) return { sym: '✓', text: 'sul percorso ideale' };
  return { sym: '+' + detour, text: detour === 1 ? 'allunga di 1 confine' : `allunga di ${detour} confini` };
}

// Il percorso di chi ha giocato: il più breve tra le aree inserite.
function playerPath() {
  if (!game.won) return [];
  const owned = ownedSet();
  const path = [];
  for (const [a, b] of legs()) {
    const prev = { [a]: null };
    const q = [a];
    for (let i = 0; i < q.length && prev[b] === undefined; i++) {
      for (const v of NB[q[i]]) if (prev[v] === undefined && owned.has(v)) { prev[v] = q[i]; q.push(v); }
    }
    const part = [];
    for (let c = b; c != null; c = prev[c]) part.unshift(c);
    path.push(...part.slice(path.length ? 1 : 0));
  }
  return path;
}

// Quanti percorsi hanno la lunghezza minima.
function countIdealPaths() {
  let total = 1;
  for (const [a, b, da, db] of legs()) {
    const ways = { [a]: 1 };
    let layer = [a];
    for (let d = 1; d <= da[b]; d++) {
      const next = new Set();
      for (const u of layer) {
        for (const v of NB[u]) {
          if (da[v] !== d || db[v] !== da[b] - d) continue;
          ways[v] = (ways[v] || 0) + ways[u];
          next.add(v);
        }
      }
      layer = [...next];
    }
    total *= ways[b];
  }
  return total;
}

// La prima scelta che ha allungato il percorso: {n, sig}.
function firstDetour() {
  const list = guesses();
  const m = list.find(x => x.color !== 'g-ok');
  return m ? { n: game.moves.indexOf(m) + 1, sig: m.sigla } : null;
}
