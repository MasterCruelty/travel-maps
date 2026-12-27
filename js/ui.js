'use strict';

// ---------- Interfaccia ----------
// Testi che dipendono dalla mappa: titolo, schede, input, aiuto.
function renderMapTexts() {
  document.title = `${GAME_TITLE} · ${MAP.title}`;
  const root = MAP.parent || mapKey;
  for (const btn of document.querySelectorAll('[data-map]')) {
    btn.setAttribute('aria-selected', String(btn.dataset.map === root));
  }
  // Selettore del livello (es. Länder | Distretti) per le mappe che ne hanno più di uno.
  const levels = MAPS[root].levels || [];
  $('levels').hidden = !levels.length;
  $('levels').innerHTML = levels.map(k =>
    `<button class="level" data-level="${k}" aria-pressed="${k === mapKey}">${esc(MAPS[k].level)}</button>`).join('');
  $('guess-input').placeholder = MAP.placeholder;
  $('guess-input').setAttribute('aria-label', MAP.placeholder.replace('…', ''));
  for (const el of document.querySelectorAll('[data-u]')) el.textContent = MAP[el.dataset.u];
  $('help-links').textContent = MAP.linksNote;
  $('legend-none').hidden = MAP !== MAPS.mondo && MAP !== MAPS.regioni;
  $('stats-map').textContent = MAP.level ? `${MAP.tab} · ${MAP.level}` : MAP.tab;
}

function renderAll() {
  $('start-name').textContent = area(game.start).name;
  $('end-name').textContent = area(game.end).name;
  $('via-box').hidden = !game.via;
  $('via-arrow').hidden = !game.via;
  $('via-name').textContent = game.via ? area(game.via).name : '';
  $('ban-box').hidden = !game.ban;
  $('ban-name').textContent = game.ban ? banName(game.ban) : '';
  $('puzzle-id').textContent = game.label;
  $('mode-daily').setAttribute('aria-pressed', String(game.mode === 'daily'));
  $('mode-practice').setAttribute('aria-pressed', String(game.mode === 'practice'));
  $('mode-archive').setAttribute('aria-pressed', String(game.mode === 'archive'));
  $('mode-trip').setAttribute('aria-pressed', String(game.mode === 'trip'));
  $('btn-new').innerHTML = nextButtonHtml();
  renderTripBar();
  renderPracticeOptions();

  const playing = !game.over;
  $('guess-input').disabled = !playing;
  $('btn-guess').disabled = !playing;
  $('actions-play').hidden = !playing;
  $('actions-over').hidden = playing;
  resetGiveUp();
  renderHintButton();

  renderStatus();
  fitMapHeight();
  paintMap();
  renderMoves();
}

// Il pulsante che porta alla partita successiva.
function nextButtonHtml() {
  if (tripHasNext()) return ic('route') + ' Prossima tratta';
  return ic('shuffle') + (game.mode === 'practice' ? ' Nuova partita' : ' Allenamento');
}

// Opzioni dell'allenamento: durata, tappa, divieto, ripasso e continente.
const LENGTHS = [['any', 'Qualsiasi'], ['short', 'Breve'], ['mid', 'Media'], ['long', 'Lunga']];
const CONTINENTS = ['Europa', 'Asia', 'Africa', 'Nord America', 'Sud America'];

function renderPracticeOptions() {
  const box = $('practice-opts');
  box.hidden = game.mode !== 'practice';
  if (box.hidden) return;
  const prefs = practicePrefs();
  const bands = lengthBands();
  const tip = (k) => k === 'any' && !prefs.cont ? 'Come nel quotidiano' : `Da ${bands[k][0]} a ${bands[k][1]} confini`;
  $('len-opts').innerHTML = LENGTHS.map(([k, name]) =>
    `<button class="level" data-len="${k}" aria-pressed="${k === prefs.len}" title="${tip(k)}">${name}</button>`).join('');
  $('btn-via').setAttribute('aria-pressed', String(prefs.via));
  $('btn-ban').setAttribute('aria-pressed', String(prefs.ban));
  $('btn-review').setAttribute('aria-pressed', String(prefs.review));
  $('cont-select').hidden = !MAP.continents;
  $('cont-select').innerHTML = `<option value="">Tutto il mondo</option>` + CONTINENTS.map(c => `<option>${c}</option>`).join('');
  $('cont-select').value = prefs.cont;
}

function setPracticePref(key, value) {
  store.set(key, value);
  newPractice();
}

function renderStatus() {
  $('guess-count').innerHTML =
    `Tentativi rimasti: <b>${Math.max(0, remaining())}</b> <span class="muted">· minimo ${game.needed} ${MAP.many}</span>`;
  $('progress').innerHTML = Array.from({ length: game.maxGuesses }, (_, i) => {
    const m = game.moves[i];
    const cls = !m ? '' : (m.type === 'hint' ? 'hint' : m.color);
    return `<span class="seg ${cls}${i === game.needed - 1 ? ' par' : ''}"></span>`;
  }).join('');
}

function renderMoves() {
  // La mossa appena fatta entra con una breve animazione; il resto no.
  const fresh = renderMoves.game === game && game.moves.length > renderMoves.count;
  renderMoves.game = game;
  renderMoves.count = game.moves.length;
  $('guesses').innerHTML = game.moves.slice().reverse().map((m, i) => {
    const p = area(m.sigla);
    const cls = fresh && i === 0 ? ' new' : '';
    if (m.type === 'hint') {
      const level = m.level || 2;
      const what = !nameHidden(m.sigla) ? esc(p.name)
        : level === 1 ? 'Contorno sulla mappa' : initialsHtml(m.sigla);
      return `<li class="hint-row${cls}"><span class="mark hint" aria-hidden="true">?</span><span>${what}</span>` +
             `<span class="reg">${level === 1 ? 'suggerimento' : 'iniziali'}</span></li>`;
    }
    const o = outcomeOf(m.sigla);
    return `<li class="${cls.trim()}"><span class="mark ${m.color}" role="img" aria-label="${o.text}" title="${o.text}">${o.sym}</span>` +
           `<span>${esc(p.name)}</span><span class="reg">${esc(p.group)}</span></li>`;
  }).join('');
}

function showMessage(text, kind = 'info', html = false) {
  const m = $('message');
  if (html) m.innerHTML = text; else m.textContent = text;
  m.className = 'message ' + kind;
  m.hidden = false;
  clearTimeout(showMessage.timer);
  if (kind !== 'err') showMessage.timer = setTimeout(clearMessage, 4000);
}
function clearMessage() { $('message').hidden = true; }

function shake() {
  const input = $('guess-input');
  input.classList.remove('shake');
  void input.offsetWidth;          // riavvia l'animazione
  input.classList.add('shake');
}
