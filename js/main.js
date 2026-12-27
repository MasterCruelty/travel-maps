'use strict';

// ---------- Modali ----------
let lastFocus = null;
function openModal(id) {
  closeModals(false);
  lastFocus = document.activeElement;
  $(id).hidden = false;
  const btn = $(id).querySelector('.primary') || $(id).querySelector('.close');
  if (btn) btn.focus();
}
function closeModals(restoreFocus = true) {
  document.querySelectorAll('.modal').forEach(m => { m.hidden = true; });
  clearInterval(countdownTimer);
  if (restoreFocus && lastFocus && lastFocus.focus) lastFocus.focus();
}

// ---------- Avvio ----------
function startGame(mode, opts) {
  game = makeGame(mode, opts);
  if (mode === 'daily') syncUrl();
  if (mode === 'daily' || mode === 'archive') restoreState();
  if (mode === 'trip') restoreTrip();
  showAll = false;
  renderZoomButton();
  clearMessage();
  setSuggestionsOpen(false);
  $('guess-input').value = '';
  renderAll();
  updateZoom(view !== null);
}

function newPractice() {
  closeModals(false);
  syncUrl();
  startGame('practice');
  // sulle mappe piccole non sempre esiste una tappa che allunghi davvero il percorso
  const prefs = practicePrefs();
  if (prefs.ban && !game.ban) showMessage('Per questa durata non c\'è un divieto adatto: partita senza divieto', 'info');
  else if (prefs.via && !game.via) showMessage('Per questa durata non c\'è una tappa adatta: partita senza tappa', 'info');
  else if (game.review) showMessage('Ripasso: il percorso ideale può passare da un\'area da rivedere', 'info');
  $('guess-input').focus();
}

// fromTab: il clic sulla linguetta già aperta non cambia il livello scelto;
// il selettore dei livelli invece passa sempre al livello indicato.
async function switchMap(key, fromTab = false) {
  if (key === mapKey && game) return;
  if (fromTab && MAPS[key].levels && MAPS[key].levels.includes(mapKey) && game) return;
  closeModals(false);
  await loadData(key);
  view = null;
  buildMap();
  renderMapTexts();
  syncUrl();
  startGame('daily');
}

function init() {
  buildMap();
  renderMapTexts();
  pruneOldStates();
  const challenge = puzzleFromUrl();
  const day = dayFromUrl();
  if (challenge) startGame('practice', { fixed: challenge });
  else if (day && day !== dailyId()) startGame('archive', { id: day });
  else if (new URLSearchParams(location.search).has('viaggio')) startTrip();
  else startGame('daily');

  const svg = $('map');
  initMapGestures();
  svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) showTooltip(e); });
  svg.addEventListener('pointerleave', hideTooltip);
  svg.addEventListener('click', (e) => {
    showTooltip(e);
    clearTimeout(showTooltip.timer);
    showTooltip.timer = setTimeout(hideTooltip, 1800);
  });

  $('guess-form').addEventListener('submit', onSubmit);
  const input = $('guess-input');
  input.addEventListener('input', updateSuggestions);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveSug(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveSug(-1); }
    else if (e.key === 'Escape') setSuggestionsOpen(false);
  });
  input.addEventListener('blur', () => setTimeout(() => setSuggestionsOpen(false), 120));
  // Alla pressione si evita solo che l'input perda il focus (e chiuda la lista).
  // La scelta avviene sul click: se la lista sparisse già alla pressione, su
  // touch screen il click finirebbe sul pulsante che c'è sotto.
  $('suggestions').addEventListener('pointerdown', (e) => e.preventDefault());
  $('suggestions').addEventListener('click', (e) => {
    const li = e.target.closest('li');
    if (li) pick(li.dataset.sig);
  });

  for (const btn of document.querySelectorAll('[data-map]')) {
    btn.addEventListener('click', () => switchMap(btn.dataset.map, true).catch(showLoadError));
  }
  $('levels').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-level]');
    if (btn && btn.dataset.level !== mapKey) switchMap(btn.dataset.level).catch(showLoadError);
  });
  $('btn-hint').addEventListener('click', () => { giveHint(); showMap(); });
  $('btn-compass').addEventListener('click', () => { giveCompass(); showMap(); });
  $('len-opts').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-len]');
    if (btn) setPracticePref('pi_len', btn.dataset.len);
  });
  $('btn-via').addEventListener('click', () => setPracticePref('pi_via', !practicePrefs().via));
  $('btn-ban').addEventListener('click', () => setPracticePref('pi_ban', !practicePrefs().ban));
  $('btn-review').addEventListener('click', () => setPracticePref('pi_review', !practicePrefs().review));
  $('cont-select').addEventListener('change', (e) => setPracticePref('pi_cont', e.target.value));
  $('btn-review-now').addEventListener('click', () => setPracticePref('pi_review', true));
  $('mode-archive').addEventListener('click', openArchive);
  $('mode-trip').addEventListener('click', () => { if (game.mode !== 'trip') startTrip(); });
  $('archive-prev').addEventListener('click', () => moveArchive(-1));
  $('archive-next').addEventListener('click', () => moveArchive(1));
  $('archive-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-id]');
    if (btn) playDay(Number(btn.dataset.id));
  });
  $('btn-challenge').addEventListener('click', shareChallenge);
  $('btn-giveup').addEventListener('click', onGiveUpClick);
  $('btn-show-result').addEventListener('click', showResult);
  $('btn-new').addEventListener('click', nextGame);
  $('btn-practice').addEventListener('click', nextGame);
  $('btn-share').addEventListener('click', share);
  $('btn-zoom').addEventListener('click', toggleShowAll);
  $('btn-detail').addEventListener('click', toggleDetail);
  $('mode-daily').addEventListener('click', () => { if (game.mode !== 'daily') { syncUrl(); startGame('daily'); } });
  $('mode-practice').addEventListener('click', () => { if (game.mode !== 'practice') newPractice(); });
  $('btn-help').addEventListener('click', () => openModal('help-modal'));
  $('btn-sound').addEventListener('click', toggleSound);
  renderSoundButton();
  $('btn-settings').addEventListener('click', openSettings);
  $('theme-opts').addEventListener('click', (e) => { if (e.target.dataset.theme) setTheme(e.target.dataset.theme); });
  systemDark.addEventListener('change', applyTheme);
  $('btn-offline').addEventListener('click', downloadOffline);
  $('btn-export').addEventListener('click', exportProgress);
  $('btn-import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', (e) => { if (e.target.files[0]) readImport(e.target.files[0]); e.target.value = ''; });
  $('btn-import-ok').addEventListener('click', applyImport);
  $('btn-stats').addEventListener('click', () => { renderStats(); openModal('stats-modal'); });

  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeModals()));
  document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', (e) => {
    if (e.target === m) closeModals();
  }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.querySelector('.modal:not([hidden])')) closeModals();
  });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (document.activeElement !== $('guess-input')) fitMapHeight();
      updateZoom(false);
    }, 100);
  });

  if (!store.get('pi_seen_help', false)) {
    openModal('help-modal');
    store.set('pi_seen_help', true);
  }

  $('btn-install').addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    $('btn-install').hidden = true;
  });
  applyTheme();
  registerServiceWorker();
}

// ---------- App installabile e senza rete ----------
// Il service worker conserva pagina, script e mappe già aperte (o scaricate
// dalle impostazioni): dopo la prima visita il gioco si apre anche offline.
// Solo sul sito pubblicato (https).
function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  navigator.serviceWorker.register(versioned('sw.js')).catch(() => { /* senza copia offline */ });
}

// Chrome e Android offrono l'installazione: il pulsante compare nell'aiuto.
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  const btn = document.getElementById('btn-install');
  if (btn) btn.hidden = false;
});

function showLoadError(err) {
  document.querySelector('main').innerHTML =
    `<p class="load-error">Errore nel caricamento dei dati: ${esc(err.message)}</p>`;
}

loadData(mapFromUrl()).then(init).catch(showLoadError);
