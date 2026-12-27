'use strict';

// ---------- Viaggio settimanale: stato e punteggio ----------
// Salvataggio: {leg, scores: [punti per tratta], cur: partita in corso}.
// Una tratta completata vale le mosse oltre il minimo; una persa costa tutti i
// tentativi in più, più uno.
const tripKey = (week = tripWeek()) => `${MAP.storagePrefix}trip_${week}`;
const loadTrip = () => Object.assign({ leg: 0, scores: [], cur: null }, store.get(tripKey(), {}));
const legScore = () => game.won ? Math.max(0, overPar()) : game.maxGuesses - game.needed + 1;
const tripTotal = (t) => t.scores.reduce((a, b) => a + b, 0);
const pts = (n) => n === 0 ? 'perfetto' : '+' + n;
const plus = (n) => n ? '+' + n : '0';

function startTrip() {
  const t = loadTrip();
  closeModals(false);
  syncUrl({ viaggio: 1 });
  startGame('trip', { leg: Math.min(t.leg, TRIP_LEGS - 1) });
}

function saveTrip() {
  const t = loadTrip();
  t.cur = { start: game.start, end: game.end, moves: game.moves, over: game.over, won: game.won, gaveUp: game.gaveUp, compassUses: game.compassUses };
  store.set(tripKey(game.id), t);
}

function restoreTrip() {
  const { cur } = loadTrip();
  if (cur && canon(cur.start) === game.start && canon(cur.end) === game.end && Array.isArray(cur.moves)) applySaved(cur);
}

function recordTrip() {
  if (game.mode !== 'trip') return;
  const t = loadTrip();
  if (t.scores.length > game.leg) return;
  t.scores[game.leg] = legScore();
  store.set(tripKey(game.id), t);
  if (t.scores.length === TRIP_LEGS) {
    const r = loadRecord();
    r.tripsDone++;
    store.set(recordKey(), r);
  }
}

const tripHasNext = () => game.mode === 'trip' && game.over && game.leg < TRIP_LEGS - 1;

// Il pulsante a fine partita: la tratta seguente nel viaggio, altrimenti una partita casuale.
function nextGame() {
  if (!tripHasNext()) { newPractice(); return; }
  const t = loadTrip();
  t.leg = game.leg + 1;
  t.cur = null;
  store.set(tripKey(), t);
  startTrip();
}

const tripCells = (t, current) => Array.from({ length: TRIP_LEGS }, (_, i) => {
  const s = t.scores[i];
  const cls = s === undefined ? '' : s === 0 ? ' g-ok' : s <= 2 ? ' g-near' : ' g-far';
  const text = s === undefined ? i + 1 : s === 0 ? '✓' : '+' + s;
  return `<i class="sq${cls}${i === current ? ' now' : ''}" title="Tratta ${i + 1}${s === undefined ? '' : ': ' + pts(s)}">${text}</i>`;
}).join('');

function renderTripBar() {
  const bar = $('trip-bar');
  bar.hidden = game.mode !== 'trip';
  if (bar.hidden) return;
  const t = loadTrip();
  bar.innerHTML = tripCells(t, game.leg) + `<span class="muted">Totale <b>${t.scores.length ? plus(tripTotal(t)) : '–'}</b></span>`;
}

function renderTripResult() {
  const box = $('result-trip');
  box.hidden = game.mode !== 'trip';
  if (box.hidden) return;
  const t = loadTrip();
  const done = t.scores.length === TRIP_LEGS;
  box.innerHTML = `<b>${done ? `Viaggio completato: ${pts(tripTotal(t))}` : `Tratta ${game.leg + 1} di ${TRIP_LEGS} · totale ${plus(tripTotal(t))}`}</b>` +
    `<div class="result-grid">${tripCells(t, game.leg)}</div>` +
    (done ? '<p class="muted small">Un nuovo viaggio parte ogni lunedì.</p>' : '');
}

function tripShareText() {
  const t = loadTrip();
  const done = t.scores.length === TRIP_LEGS;
  const grid = t.scores.map(s => s === 0 ? '🟩' : s <= 2 ? '🟧' : '🟥').join('') + '⬜'.repeat(TRIP_LEGS - t.scores.length);
  return [`${GAME_TITLE} · ${MAP.title} · Viaggio #${game.id} · ${done ? pts(tripTotal(t)) : `${t.scores.length}/${TRIP_LEGS} tratte, ${plus(tripTotal(t))}`}`,
    grid, gameUrl()].filter(Boolean).join('\n');
}
