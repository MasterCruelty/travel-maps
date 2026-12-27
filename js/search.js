'use strict';

// ---------- Autocompletamento ----------
let suggestionList = [];
let activeSug = -1;

// Restituisce [[id, punteggio]] ordinati: 0 esatto, 1 inizio, 2 inizio parola, 3 contenuto.
function searchAreas(q) {
  const best = new Map();
  const consider = (sig, score) => { if (!best.has(sig) || score < best.get(sig)) best.set(sig, score); };
  if (MAP.codes && NAME_INDEX[q] && q.length <= 2) consider(NAME_INDEX[q], 0);   // sigla esatta
  for (const { sigla, key } of SEARCH_KEYS) {
    if (key === q) consider(sigla, 0);
    else if (key.startsWith(q)) consider(sigla, 1);
    else if (key.includes(' ' + q)) consider(sigla, 2);
    else if (q.length >= 3 && key.includes(q)) consider(sigla, 3);
  }
  return [...best].sort((a, b) => a[1] - b[1] ||
    area(a[0]).name.localeCompare(area(b[0]).name, 'it'));
}

const available = (sig) => sig !== game.start && sig !== game.end && !isGuessed(sig) && !BAN.has(sig);

function updateSuggestions() {
  const q = norm($('guess-input').value);
  suggestionList = q ? searchAreas(q).filter(([s]) => available(s)).slice(0, 8).map(([s]) => s) : [];
  activeSug = -1;
  const box = $('suggestions');
  box.innerHTML = suggestionList.map((s, i) => {
    const p = area(s);
    return `<li id="sug-${i}" role="option" data-sig="${s}"><span>${esc(p.name)}</span><span class="reg">${esc(p.group)}</span></li>`;
  }).join('');
  setSuggestionsOpen(suggestionList.length > 0);
}

function setSuggestionsOpen(open) {
  $('suggestions').hidden = !open;
  $('guess-input').setAttribute('aria-expanded', String(open));
  if (!open) $('guess-input').removeAttribute('aria-activedescendant');
}

function moveSug(dir) {
  if (!suggestionList.length) return;
  activeSug = (activeSug + dir + suggestionList.length) % suggestionList.length;
  [...$('suggestions').children].forEach((li, i) => li.classList.toggle('active', i === activeSug));
  $('guess-input').setAttribute('aria-activedescendant', 'sug-' + activeSug);
}

// Cosa inviare quando si preme Invio senza aver scelto dalla lista.
function resolveTyped(raw) {
  const q = norm(raw);
  if (!q) return { empty: true };
  if (NAME_INDEX[q]) return { sig: NAME_INDEX[q] };
  const found = searchAreas(q);
  const open = found.filter(([s]) => available(s));
  if (open.length === 1) return { sig: open[0][0] };
  if (open.length > 1 && open[0][1] < open[1][1]) return { sig: open[0][0] };
  if (open.length > 1) return { ambiguous: true };
  return { sig: found.length ? found[0][0] : null };
}

function pick(sig) {
  $('guess-input').value = '';
  setSuggestionsOpen(false);
  submitGuess(sig);
  $('guess-input').focus();
}

function onSubmit(e) {
  e.preventDefault();
  if (activeSug >= 0) { pick(suggestionList[activeSug]); return; }
  const r = resolveTyped($('guess-input').value);
  if (r.empty) return;
  if (r.ambiguous) { showMessage(MAP.ambiguous, 'warn'); return; }
  const tip = !r.sig && (MAP.unknownHints || {})[norm($('guess-input').value)];
  if (tip) { showMessage(tip, 'warn'); shake(); playSound('error'); return; }
  pick(r.sig);
}
