'use strict';

// ---------- Mosse ----------
function submitGuess(sig) {
  if (game.over) return;
  if (!sig) { showMessage(MAP.unknown, 'err'); shake(); playSound('error'); return; }
  const name = area(sig).name;
  if (isEndpoint(sig)) {
    const role = sig === game.start ? 'la partenza' : sig === game.end ? "l'arrivo" : 'la tappa';
    showMessage(`${name} è già ${role}`, 'warn'); shake(); playSound('error'); return;
  }
  if (BAN.has(sig)) {
    const zone = MAP.banGroup ? `${name} è in un'area vietata (${banName(sig)})` : `${name} è vietata`;
    showMessage(`${zone}: il percorso deve girarci intorno`, 'warn'); shake(); playSound('error'); return;
  }
  if (isGuessed(sig)) { showMessage(`${name} ${MAP.already}`, 'warn'); shake(); playSound('error'); return; }

  const color = colorFor(sig);
  game.moves.push({ sigla: sig, type: 'guess', color });
  game.compass = null;
  clearMessage();
  playSound(color, Math.min(okStreak() - 1, 6));
  $('outcome').textContent = `${name}: ${outcomeOf(sig).text}`;       // per i lettori di schermo
  afterMove();
}

// Il suggerimento procede a livelli sulla stessa area, ognuno costa un tentativo:
// prima il contorno sulla mappa (senza nome), poi le iniziali.
function pendingHint() {
  const m = game.moves.find(x => x.type === 'hint' && !isGuessed(x.sigla));
  return m ? m.sigla : null;
}

// Il prossimo passo utile e l'area già nota da cui ci si arriva.
function nextStep() {
  const pending = pendingHint();
  if (pending) {
    const owned = ownedSet();
    const from = NB[pending].filter(n => owned.has(n))
      .sort((a, b) => game.distStart[a] - game.distStart[b])[0];
    return { sig: pending, from: from || game.start };
  }
  return bestCompletion()[0] || null;
}

function giveHint() {
  if (game.over) return;
  const step = nextStep();
  if (!step) return;
  const sig = step.sig;
  const level = hintLevel(sig);
  if (level >= 2) { showMessage(`Hai già tutti gli aiuti per questo passo: ${initialsHtml(sig)}`, 'info', true); return; }
  if (remaining() <= 1) { showMessage('Non hai abbastanza tentativi per un suggerimento', 'warn'); return; }
  game.moves.push({ sigla: sig, type: 'hint', level: level + 1 });
  game.compass = null;
  playSound('hint');
  if (level === 0) showMessage('Il contorno del prossimo passo utile è sulla mappa', 'info');
  else showMessage(`Iniziali: ${initialsHtml(sig)}`, 'info', true);
  afterMove();
}

// La direzione è gratuita: una freccia sulla mappa e il punto cardinale del
// prossimo passo utile, senza contorno né nome. Si conta nel risultato.
function giveCompass() {
  if (game.over) return;
  const step = nextStep();
  if (!step) return;
  const fresh = !game.compass || game.compass.to !== step.sig;
  game.compass = { from: step.from, to: step.sig };
  if (fresh) game.compassUses++;
  saveState();
  paintMap();
  playSound('hint');
  const from = nameHidden(step.from) ? "l'area suggerita" : area(step.from).name;
  showMessage(`Il prossimo passo utile è a ${bearing(step.from, step.sig)} di ${from}`, 'info');
}

function renderHintButton() {
  const sig = pendingHint();
  const level = sig ? hintLevel(sig) : 0;
  $('btn-hint').innerHTML = ic('bulb') + (level === 0 ? ' Suggerimento <small>(−1 tentativo)</small>'
    : level === 1 ? ' Iniziali <small>(−1 tentativo)</small>'
    : ' Iniziali <small>(già usate)</small>');
}

function afterMove() {
  const owned = ownedSet();
  if (legs().every(([a, b]) => connected(a, b, owned))) {
    game.won = true;
    game.over = true;
  } else if (remaining() <= 0) {
    game.over = true;
  }
  saveState();
  renderAll();
  updateZoom();
  if (game.over) {
    const end = !game.won ? 'lose' : overPar() <= 0 ? 'perfect' : 'win';
    setTimeout(() => playSound(end), 280);
    finish();
  }
}

function giveUp() {
  if (game.over) return;
  game.over = true;
  game.gaveUp = true;
  saveState();
  renderAll();
  updateZoom();
  playSound('lose');
  finish();
}

function resetGiveUp() {
  const btn = $('btn-giveup');
  clearTimeout(resetGiveUp.timer);
  btn.classList.remove('confirm');
  btn.innerHTML = ic('flag') + ' Mi arrendo';
}

function onGiveUpClick() {
  const btn = $('btn-giveup');
  if (btn.classList.contains('confirm')) { resetGiveUp(); giveUp(); return; }
  btn.classList.add('confirm');
  btn.textContent = 'Sicuro? Tocca di nuovo';
  resetGiveUp.timer = setTimeout(resetGiveUp, 3500);
}

function finish() {
  recordStats();
  recordResult();
  recordTrip();
  game.unlocked = recordProgress();
  const shown = game;
  setTimeout(() => { if (game === shown) showResult(); }, REDUCED_MOTION ? 0 : 700);
}
