'use strict';

// ---------- Statistiche ----------
function defaultStats() {
  return { played: 0, won: 0, streak: 0, maxStreak: 0, dist: {}, lastDailyId: null, lastWonId: null };
}

function loadStats() {
  const s = Object.assign(defaultStats(), store.get(statsKey(), {}));
  // compatibilità con la versione precedente, che non salvava lastWonId
  if (s.lastWonId == null && s.streak > 0) s.lastWonId = s.lastDailyId;
  return s;
}

function recordStats() {
  if (game.mode !== 'daily') return;
  const s = loadStats();
  if (s.lastDailyId === game.id) return;     // già registrata
  s.played++;
  if (game.won) {
    s.won++;
    s.streak = s.lastWonId === game.id - 1 ? s.streak + 1 : 1;
    s.maxStreak = Math.max(s.maxStreak, s.streak);
    s.lastWonId = game.id;
    const k = overPar() <= 0 ? 'P' : '+' + overPar();
    s.dist[k] = (s.dist[k] || 0) + 1;
  } else {
    s.streak = 0;
    s.dist.X = (s.dist.X || 0) + 1;
  }
  s.lastDailyId = game.id;
  store.set(statsKey(), s);
}

// ---------- Archivio ----------
// L'esito di ogni quotidiano, oggi o dall'archivio: 'P', '+N', 'X' (perso), 'A' (arreso).
const loadResults = () => store.get(resultsKey(), {});
const isWinCode = (c) => c === 'P' || c === 'V' || c[0] === '+';
const resultCode = () => !game.won ? (game.gaveUp ? 'A' : 'X') : overPar() <= 0 ? 'P' : '+' + overPar();

function recordResult() {
  if (!isDailyLike()) return;
  const r = loadResults();
  if (r[game.id]) return;
  r[game.id] = resultCode();
  store.set(resultsKey(), r);
}

// ---------- Traguardi ----------
// Contatori per mappa; le aree visitate sono partenze, arrivi, tappe e aree indovinate.
function loadRecord(m = MAP) {
  return Object.assign({ wins: 0, perfects: 0, cleanWins: 0, longest: 0, viaWins: 0, archiveWins: 0, tripsDone: 0, visited: [], missed: {}, unlocked: [] },
    store.get(recordKey(m), {}));
}

// Le aree da ripassare: quelle del percorso ideale mancate o viste solo con un
// aiuto. Indovinarne una la toglie un po' alla volta.
function updateMissed(r) {
  const gave = !game.won;
  for (const s of idealPath()) {
    if (isEndpoint(s) || (isGuessed(s) && !isHinted(s))) continue;
    if (gave || isHinted(s)) r.missed[s] = Math.min(5, (r.missed[s] || 0) + 1);
  }
  for (const m of guesses()) {
    if (!r.missed[m.sigla] || isHinted(m.sigla) || m.color !== 'g-ok') continue;
    if (--r.missed[m.sigla] <= 0) delete r.missed[m.sigla];
  }
}

const ACHIEVEMENTS = [
  { id: 'first', name: 'Prima tappa', desc: 'Completa una partita', test: r => r.wins >= 1 },
  { id: 'wins10', name: 'Viaggiatore', desc: 'Completa 10 partite', test: r => r.wins >= 10 },
  { id: 'wins50', name: 'Veterano', desc: 'Completa 50 partite', test: r => r.wins >= 50 },
  { id: 'perfect', name: 'Rotta perfetta', desc: 'Una partita perfetta', test: r => r.perfects >= 1 },
  { id: 'perfect10', name: 'Navigatore', desc: '10 partite perfette', test: r => r.perfects >= 10 },
  { id: 'clean', name: 'A memoria', desc: 'Vinci senza aiuti un percorso di 6 confini o più', test: r => r.cleanWins >= 1 },
  { id: 'long', name: 'Lungo viaggio', desc: "Completa un percorso di durata 'Lunga'", test: r => r.longest >= mapBands().long[0] },
  { id: 'via', name: 'Tappa obbligata', desc: 'Completa una partita con la tappa', test: r => r.viaWins >= 1 },
  { id: 'streak7', name: 'Settimana piena', desc: 'Completa 7 quotidiani di fila', test: (r, s) => s.maxStreak >= 7 },
  { id: 'archive10', name: 'Archivista', desc: "Completa 10 puzzle dell'archivio", test: r => r.archiveWins >= 10 },
  { id: 'trip', name: 'Giro completo', desc: 'Completa le sette tratte di un viaggio settimanale', test: r => r.tripsDone >= 1 },
  { id: 'explore50', name: 'Esploratore', desc: 'Visita metà delle aree della mappa', test: r => r.visited.length * 2 >= SIGLAS.length },
  { id: 'explore100', name: 'Cartografo', desc: 'Visita tutte le aree della mappa', test: r => r.visited.length >= SIGLAS.length },
  { id: 'allmaps', name: 'Giramondo', desc: 'Vinci almeno una volta su ogni mappa', test: () => Object.values(MAPS).every(m => loadRecord(m).wins >= 1) },
];

const unlockedNow = (r) => { const s = loadStats(); return ACHIEVEMENTS.filter(a => a.test(r, s)).map(a => a.id); };

// Aggiorna i contatori a fine partita e restituisce i traguardi appena sbloccati.
function recordProgress() {
  const r = loadRecord();
  const visited = new Set(r.visited.map(canon).filter(s => NB[s]));
  r.missed = Object.fromEntries(Object.entries(r.missed).map(([s, n]) => [canon(s), n]).filter(([s]) => NB[s]));
  updateMissed(r);
  for (const s of [...endpoints(), ...guesses().map(m => m.sigla)]) visited.add(s);
  r.visited = [...visited];
  if (game.won) {
    r.wins++;
    if (overPar() <= 0) r.perfects++;
    if (!game.moves.some(m => m.type === 'hint') && !game.compassUses && game.opt >= 6) r.cleanWins++;
    r.longest = Math.max(r.longest, game.opt);
    if (game.via) r.viaWins++;
    if (game.mode === 'archive') r.archiveWins++;
  }
  const before = new Set(r.unlocked);
  // salvato prima del controllo, così 'Giramondo' vede anche questa vittoria
  store.set(recordKey(), r);
  r.unlocked = unlockedNow(r);
  store.set(recordKey(), r);
  return r.unlocked.filter(id => !before.has(id));
}

function renderBadges() {
  const r = loadRecord();
  const got = new Set(unlockedNow(r));
  $('badges-count').textContent = `${got.size}/${ACHIEVEMENTS.length}`;
  $('badges').innerHTML = ACHIEVEMENTS.map(a =>
    `<div class="badge${got.has(a.id) ? ' got' : ''}">${ic('medal')}<span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span></div>`).join('');
  const weak = Object.entries(r.missed).map(([s, n]) => [canon(s), n]).filter(([s]) => NB[s]).sort((a, b) => b[1] - a[1]);
  $('review-list').textContent = weak.length ? weak.slice(0, 10).map(([s]) => area(s).name).join(', ') + (weak.length > 10 ? ` e altre ${weak.length - 10}` : '')
    : 'Nessuna, per ora: qui finiscono le aree mancate o trovate con un aiuto.';
  $('btn-review-now').hidden = !weak.length;
  const visited = new Set(r.visited.map(canon));
  const n = SIGLAS.filter(s => visited.has(s)).length;
  $('explore-count').textContent = `${n}/${SIGLAS.length} ${MAP.many}`;
  const vb = DATA.viewBox.join(' ');
  $('explore-map').setAttribute('viewBox', vb);
  $('explore-map').innerHTML = (DATA.context ? `<path class="context" d="${DATA.context}"/>` : '') +
    SIGLAS.map(s => `<path class="xp${visited.has(s) ? ' seen' : ''}" d="${area(s).path}"><title>${esc(area(s).name)}</title></path>`).join('');
}

function renderStats() {
  const s = loadStats();
  const streak = s.lastWonId != null && s.lastWonId >= dailyId() - 1 ? s.streak : 0;
  const pct = s.played ? Math.round(s.won / s.played * 100) : 0;
  const rank = k => k === 'P' ? -1 : k === 'X' ? 999 : parseInt(k.slice(1), 10);
  const keys = Object.keys(s.dist).sort((a, b) => rank(a) - rank(b));
  const max = Math.max(1, ...keys.map(k => s.dist[k]));
  const label = k => k === 'P' ? 'Perfetto' : k === 'X' ? 'Perse' : k;
  const bars = keys.length
    ? keys.map(k => `<div class="dist-bar"><span class="k">${label(k)}</span>` +
        `<span class="bar${k === 'X' ? ' lost' : ''}" style="width:${Math.max(8, s.dist[k] / max * 100)}%">${s.dist[k]}</span></div>`).join('')
    : '<p class="muted small">Gioca il puzzle quotidiano per iniziare a raccogliere statistiche.</p>';
  $('stats-body').innerHTML = `
    <div class="stat-row">
      <div><div class="num">${s.played}</div><div class="lbl">Giocate</div></div>
      <div><div class="num">${pct}%</div><div class="lbl">Vittorie</div></div>
      <div><div class="num">${streak}</div><div class="lbl">Serie</div></div>
      <div><div class="num">${s.maxStreak}</div><div class="lbl">Record</div></div>
    </div>
    <div class="dist"><b>Distribuzione punteggi</b>${bars}</div>`;
  renderBadges();
}

// Calendario dei quotidiani: un mese alla volta, colorato con gli esiti.
let archiveMonth = null;     // [anno, mese]

function openArchive() {
  const d = isDailyLike() ? dateOfId(game.id) : new Date();
  archiveMonth = [d.getFullYear(), d.getMonth()];
  renderArchive();
  openModal('archive-modal');
}

function renderArchive() {
  const [y, m] = archiveMonth;
  const results = loadResults();
  const today = dailyId();
  const first = new Date(y, m, 1);
  const days = new Date(y, m + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7;          // la settimana parte da lunedì
  const cls = (code) => !code ? '' : code === 'P' ? ' r-p' : isWinCode(code) ? ' r-w' : ' r-x';
  let cells = '<span class="blank"></span>'.repeat(offset);
  for (let day = 1; day <= days; day++) {
    const id = idOfDate(new Date(y, m, day));
    const code = results[id];
    const open = !code && store.get(dailyPrefix() + id, null);
    const playable = id >= 1 && id <= today;
    const words = { P: 'perfetto', X: 'perso', A: 'arreso', V: 'completato' };
    const label = code ? ` · ${words[code] || code}` : open ? ' · in corso' : '';
    cells += playable
      ? `<button class="day${cls(code)}${open ? ' r-open' : ''}${id === today ? ' today' : ''}${game.id === id && isDailyLike() ? ' current' : ''}" data-id="${id}" title="Puzzle #${id}${label}">${day}</button>`
      : `<span class="day off">${day}</span>`;
  }
  $('archive-grid').innerHTML = cells;
  $('archive-month').textContent = first.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  $('archive-prev').disabled = new Date(y, m, 0) < DAILY_EPOCH;
  $('archive-next').disabled = new Date(y, m + 1, 1) > new Date();
  const ids = Object.keys(results);
  const perfect = ids.filter(k => results[k] === 'P').length;
  const won = ids.filter(k => isWinCode(results[k])).length;
  $('archive-summary').textContent = `${ids.length} giocati su ${today} · ${won} completati · ${perfect} perfetti`;
}

function moveArchive(step) {
  const [y, m] = archiveMonth;
  const d = new Date(y, m + step, 1);
  archiveMonth = [d.getFullYear(), d.getMonth()];
  renderArchive();
}

function playDay(id) {
  closeModals(false);
  if (id === dailyId()) { syncUrl(); startGame('daily'); return; }
  syncUrl({ giorno: id });
  startGame('archive', { id });
}

// ---------- Salvataggio della partita quotidiana ----------
function saveState() {
  if (game.mode === 'trip') { saveTrip(); return; }
  if (!isDailyLike()) return;
  store.set(dailyPrefix() + game.id, {
    start: game.start, end: game.end, via: game.via,
    moves: game.moves, over: game.over, won: game.won, gaveUp: game.gaveUp,
    compassUses: game.compassUses, code: game.over ? resultCode() : null,
  });
}

function restoreState() {
  const saved = store.get(dailyPrefix() + game.id, null);
  // Il salvataggio vale solo se si riferisce allo stesso puzzle.
  if (!saved || canon(saved.start) !== game.start || canon(saved.end) !== game.end ||
      (saved.via || null) !== game.via || !Array.isArray(saved.moves)) return;
  applySaved(saved);
}

function applySaved(saved) {
  game.moves = saved.moves.map(m => ({ ...m, sigla: canon(m.sigla) })).filter(m => NB[m.sigla]);
  game.over = !!saved.over;
  game.won = !!saved.won;
  game.gaveUp = !!saved.gaveUp;
  game.compassUses = saved.compassUses || 0;
}

// Le partite salvate restano una settimana; il loro esito passa prima
// nell'archivio, così il calendario le mostra anche dopo.
function pruneOldStates() {
  const keep = dailyId() - 7;
  for (const map of Object.values(MAPS)) {
    const prefix = map.storagePrefix + 'daily_';
    const rKey = map.storagePrefix + 'results_v1';
    const results = store.get(rKey, {});
    let changed = false;
    for (const k of store.keys()) {
      const n = k.startsWith(prefix) ? Number(k.slice(prefix.length)) : NaN;
      if (!Number.isInteger(n)) continue;
      const s = store.get(k, null);
      // le partite salvate prima dell'archivio non hanno il punteggio: 'V' = vinta
      if (s && s.over && !results[n]) {
        results[n] = s.code || (s.won ? 'V' : s.gaveUp ? 'A' : 'X');
        changed = true;
      }
      if (n < keep) store.remove(k);
    }
    if (changed) store.set(rKey, results);
  }
}
