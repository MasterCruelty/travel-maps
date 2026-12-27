'use strict';

// ---------- Risultato e condivisione ----------
function scoreText() {
  if (!game.won) return game.gaveUp ? 'Arreso' : 'X';
  return overPar() <= 0 ? 'Perfetto' : '+' + overPar();
}

const routeText = () => endpointsInOrder().map(s => area(s).name).join(' → ') + (game.ban ? ` (vietato: ${banName(game.ban)})` : '');
const endpointsInOrder = () => game.via ? [game.start, game.via, game.end] : [game.start, game.end];

function showResult() {
  const route = routeText();
  let title;
  if (game.won) title = overPar() <= 0 ? 'Perfetto!' : 'Completato!';
  else title = game.gaveUp ? 'Ti sei arreso' : 'Tentativi esauriti';
  $('result-title').textContent = title;
  $('result-title').className = game.won ? 'won' : 'lost';
  $('result-sub').textContent = `${route} · ${scoreText()} (${game.moves.length}/${game.maxGuesses})` +
    (game.compassUses ? ` · direzione ×${game.compassUses}` : '');
  $('result-grid').innerHTML = game.moves.map(m => m.type === 'hint' ? '<i class="sq hint" title="Suggerimento">?</i>'
    : `<i class="sq ${m.color}" title="${esc(area(m.sigla).name)}: ${outcomeOf(m.sigla).text}">${outcomeOf(m.sigla).sym}</i>`).join('') || '—';
  renderComparison();
  renderTripResult();

  const unlocked = (game.unlocked || []).map(id => ACHIEVEMENTS.find(a => a.id === id)).filter(Boolean);
  $('result-badges').hidden = !unlocked.length;
  $('result-badges').innerHTML = unlocked.length ? `<b>${unlocked.length > 1 ? 'Traguardi sbloccati' : 'Traguardo sbloccato'}</b>` +
    unlocked.map(a => `<div class="badge got">${ic('medal')}<span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span></div>`).join('') : '';

  $('btn-practice').innerHTML = nextButtonHtml();
  $('btn-practice').className = tripHasNext() ? 'primary' : 'ghost';
  $('btn-share').className = tripHasNext() ? 'ghost' : 'primary';
  $('share-ok').hidden = true;
  renderFacts();
  openModal('result-modal');
  startCountdown();
}

// Il percorso di chi ha giocato accanto a quello ideale, con il punto in cui si
// sono separati e quante soluzioni minime c'erano.
function renderComparison() {
  const ideal = idealPath();
  const mine = playerPath();
  const steps = (path, mark) => path.map(s => {
    const off = mark && !isEndpoint(s) && detourOf(s) > 0;
    return `<span class="step${s === game.via ? ' via' : ''}${off ? ' off' : ''}">${esc(area(s).name)}${off ? ` <small>${outcomeOf(s).sym}</small>` : ''}</span>`;
  }).join(' <span class="sep">›</span> ');
  const inner = (path) => path.length - (game.via ? 3 : 2);
  const same = mine.join() === ideal.join();
  const row = (cls, title, html) => `<div class="cmp ${cls}"><b>${title}</b><div>${html}</div></div>`;
  let html = '';
  if (mine.length && !same) html += row('mine', `Il tuo percorso (${inner(mine)} ${MAP.many})`, steps(mine, true));
  const extra = game.via ? ' oltre alla tappa' : '';
  html += row('ideal', same ? `Il tuo percorso, ideale (${game.needed} ${MAP.many}${extra})`
    : `Un percorso ideale (${game.needed} ${MAP.many}${extra})`, steps(ideal));
  const notes = [];
  const first = firstDetour();
  if (first) {
    const o = outcomeOf(first.sig);
    notes.push(`Prima deviazione alla mossa ${first.n}: <b>${esc(area(first.sig).name)}</b>, ${o.text}.`);
  }
  const n = countIdealPaths();
  notes.push(n === 1 ? 'Il percorso minimo era uno solo.' : `I percorsi minimi possibili erano ${n.toLocaleString('it-IT')}.`);
  $('result-path').innerHTML = html + `<p class="cmp-notes">${notes.join(' ')}</p>`;
}

// ---------- Curiosità ----------
// Caricate solo a fine partita: non pesano sull'avvio del gioco.
async function loadFacts(key) {
  if (!(key in factsCache)) {
    try {
      factsCache[key] = await fetchJson(MAPS[key].facts);
    } catch {
      factsCache[key] = {};
    }
  }
  return factsCache[key];
}

// Una curiosità su partenza e arrivo, mostrata solo a partita vinta.
// Nel quotidiano la scelta è fissa per quel giorno, così è la stessa per tutti.
async function renderFacts() {
  const box = $('result-facts');
  box.hidden = true;
  box.innerHTML = '';
  if (!game.won) return;
  const shown = game;
  const facts = await loadFacts(mapKey);
  if (game !== shown) return;
  const seed = game.id || Math.floor(Math.random() * 1000);
  const items = [game.start, game.end].map((sig, i) => {
    const entry = facts[sig];
    if (!entry || !entry.facts || !entry.facts.length) return '';
    const text = entry.facts[(seed + i) % entry.facts.length];
    const src = (entry.sources || []).find(u => /^https?:\/\//.test(u));
    return `<div class="fact"><div class="fact-place">${esc(area(sig).name)}</div>` +
           `<p>${esc(text)}</p>` +
           (src ? `<a href="${esc(src)}" target="_blank" rel="noopener">Fonte</a>` : '') + '</div>';
  }).filter(Boolean);
  if (!items.length) return;
  box.innerHTML = '<b>Lo sapevi?</b>' + items.join('');
  box.hidden = false;
}

function startCountdown() {
  const el = $('next-puzzle');
  clearInterval(countdownTimer);
  if (game.mode !== 'daily') { el.hidden = true; return; }
  const tick = () => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const s = Math.max(0, Math.floor((next - now) / 1000));
    if (dailyId() !== game.id) {
      el.textContent = 'È disponibile un nuovo puzzle: ricarica la pagina!';
      clearInterval(countdownTimer);
    } else {
      const hh = String(Math.floor(s / 3600)).padStart(2, '0');
      const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      el.textContent = `Prossimo puzzle tra ${hh}:${mm}:${ss}`;
    }
  };
  tick();
  el.hidden = false;
  countdownTimer = setInterval(tick, 1000);
}

// Il quotidiano si condivide con il suo numero, che resta giocabile
// dall'archivio; le altre partite con partenza, arrivo e tappa.
function gameUrl(challenge = false) {
  if (!/^https?:/.test(location.protocol)) return '';
  const params = isDailyLike() && !challenge ? { giorno: game.id }
    : game.mode === 'trip' && !challenge ? { viaggio: 1 }
    : { da: game.start, a: game.end, ...(game.via ? { via: game.via } : {}), ...(game.ban ? { no: game.ban } : {}) };
  return location.origin + urlFor(params);
}

function shareText() {
  if (game.mode === 'trip') return tripShareText();
  const head = isDailyLike()
    ? `${GAME_TITLE} · ${MAP.title} #${game.id} · ${scoreText()}`
    : `${GAME_TITLE} · ${MAP.title} (${game.label.toLowerCase()}) · ${scoreText()}`;
  const grid = game.moves.map(m => EMOJI[m.type === 'hint' ? 'hint' : m.color]).join('');
  const compass = game.compassUses ? ` 🧭×${game.compassUses}` : '';
  return [head, routeText(), `${grid} (${game.moves.length}/${game.maxGuesses})${compass}`, gameUrl()].filter(Boolean).join('\n');
}

// Un link per far giocare a un amico la stessa tratta, in allenamento.
async function shareChallenge() {
  const url = gameUrl(true);
  if (!url) return;
  const text = `Sfida su ${GAME_TITLE} · ${MAP.title}: ${routeText()}`;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (navigator.share && touch) {
    try { await navigator.share({ text, url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await copyText(`${text}\n${url}`);
    $('share-ok').textContent = 'Link della sfida copiato: chi lo apre gioca la stessa tratta.';
  } catch {
    $('share-ok').textContent = url;
  }
  $('share-ok').hidden = false;
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback per contesti non sicuri (es. http://192.168.x.x)
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  if (!ok) throw new Error('copia non riuscita');
}

async function share() {
  const text = shareText();
  const touch = matchMedia('(pointer: coarse)').matches;
  if (navigator.share && touch) {
    try { await navigator.share({ text }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await copyText(text);
    $('share-ok').textContent = 'Copiato negli appunti!';
  } catch {
    $('share-ok').textContent = 'Impossibile copiare: seleziona il testo qui sopra.';
  }
  $('share-ok').hidden = false;
}
