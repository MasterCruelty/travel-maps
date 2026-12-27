'use strict';

// ---------- Suoni ----------
// Sintetizzati al momento con Web Audio: nessun file audio da scaricare.
// Ogni esito ha il suo timbro; le scelte ottimali di fila salgono di tono.
// Sul telefono una breve vibrazione accompagna errori e fine partita.
let audioCtx = null;
let soundOn = store.get('pi_sound', true);
const soundLog = [];                 // ultimi suoni suonati (usato dai test)

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);   // numero MIDI -> Hz

function tone(freq, start, dur, { type = 'triangle', gain = .22, slide = 0 } = {}) {
  const t0 = audioCtx.currentTime + start;
  const osc = audioCtx.createOscillator();
  const env = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  // scelta sul percorso ideale: due note che salgono, più acute a ogni scelta ottimale di fila
  'g-ok': (step = 0) => { const b = 76 + step * 2; tone(NOTE(b), 0, .14); tone(NOTE(b + 5), .08, .22); },
  'g-near': () => tone(NOTE(67), 0, .22, { gain: .2 }),
  'g-far': () => { tone(NOTE(62), 0, .16, { gain: .2 }); tone(NOTE(57), .12, .26, { gain: .2 }); },
  'g-none': () => tone(110, 0, .3, { type: 'sine', gain: .35, slide: .6 }),
  error: () => tone(150, 0, .12, { type: 'square', gain: .06, slide: .8 }),
  hint: () => [84, 88, 91].forEach((n, i) => tone(NOTE(n), i * .06, .18, { type: 'sine', gain: .12 })),
  perfect: () => {
    [72, 76, 79, 84].forEach((n, i) => tone(NOTE(n), i * .1, .3));
    [72, 76, 79, 84].forEach(n => tone(NOTE(n), .45, .9, { type: 'sine', gain: .1 }));
  },
  win: () => [72, 76, 79].forEach((n, i) => tone(NOTE(n), i * .11, i === 2 ? .5 : .25)),
  lose: () => [67, 63, 60].forEach((n, i) => tone(NOTE(n), i * .16, i === 2 ? .6 : .26, { gain: .18 })),
};
const VIBRATION = { 'g-far': [35], 'g-none': [60, 40, 60], error: [25], perfect: [30, 60, 30, 60, 90], win: [30, 60, 60], lose: [140] };

function playSound(name, step = 0) {
  if (!soundOn) return;
  soundLog.push(name);
  if (soundLog.length > 20) soundLog.shift();
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    SOUNDS[name](step);
  } catch { /* audio non disponibile */ }
  if (VIBRATION[name] && navigator.vibrate) { try { navigator.vibrate(VIBRATION[name]); } catch { /* idem */ } }
}

// Quante scelte ottimali di fila chiudono l'elenco delle mosse.
function okStreak() {
  let n = 0;
  for (let i = game.moves.length - 1; i >= 0 && game.moves[i].type === 'guess' && game.moves[i].color === 'g-ok'; i--) n++;
  return n;
}

function renderSoundButton() {
  const btn = $('btn-sound');
  btn.innerHTML = ic(soundOn ? 'sound' : 'mute');
  btn.title = soundOn ? 'Disattiva i suoni' : 'Attiva i suoni';
  btn.setAttribute('aria-label', btn.title);
  btn.setAttribute('aria-pressed', String(soundOn));
}

function toggleSound() {
  soundOn = !soundOn;
  store.set('pi_sound', soundOn);
  renderSoundButton();
  playSound('g-ok');
}
