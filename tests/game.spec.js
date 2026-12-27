const { test, expect } = require('@playwright/test');

// Caserta -> Firenze: percorso minimo Frosinone, Roma, Viterbo, Siena.
const CHALLENGE = '/?da=CE&a=FI';

test.beforeEach(async ({ page }) => {
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem('pi_seen_help', 'true'));
});

test.afterEach(async ({ page }) => {
  expect(page.errors).toEqual([]);
});

async function open(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => typeof game !== 'undefined' && game !== null);
}

async function guess(page, text) {
  await page.fill('#guess-input', text);
  await page.press('#guess-input', 'Enter');
}

const state = (page) => page.evaluate(() => ({
  start: game.start, end: game.end, mode: game.mode, over: game.over, won: game.won,
  moves: game.moves.map(m => m.type + ':' + m.sigla),
}));

test('mostra il puzzle quotidiano con la mappa completa', async ({ page }) => {
  await open(page, '/');
  await expect(page.locator('.prov')).toHaveCount(110);
  const s = await state(page);
  expect(s.mode).toBe('daily');
  await expect(page.locator(`#p-${s.start}`)).toHaveClass(/start/);
  await expect(page.locator(`#p-${s.end}`)).toHaveClass(/end/);
  await expect(page.locator('#layer-labels text')).toHaveCount(2);
  await expect(page.locator('#puzzle-id')).toHaveText(/Puzzle #\d+/);
});

test('nel quotidiano la mappa si scopre man mano e compare tutta a fine partita', async ({ page }) => {
  await open(page, '/');
  const visible = page.locator('.prov:not(.hidden)');
  await expect(visible).toHaveCount(2);
  await expect(page.locator('#layer-regions')).toBeHidden();
  await expect(page.locator('.sea:not(.hidden)')).toHaveCount(0);

  const s = await state(page);
  const far = await page.evaluate(() =>
    SIGLAS.find(x => x !== game.start && x !== game.end && !NB[game.start].includes(x) && !NB[game.end].includes(x)));
  await page.evaluate(x => submitGuess(x), far);
  await expect(visible).toHaveCount(3);
  await expect(page.locator(`#p-${far}`)).not.toHaveClass(/hidden/);
  await expect(page.locator(`#p-${s.start}`)).toHaveClass(/start/);

  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await expect(visible).toHaveCount(110);
  await expect(page.locator('#layer-regions')).toBeVisible();
  await expect(page.locator('.sea:not(.hidden)')).toHaveCount(2);
});

test('in allenamento la mappa è sempre completa', async ({ page }) => {
  await open(page, CHALLENGE);
  await expect(page.locator('.prov:not(.hidden)')).toHaveCount(110);
  await expect(page.locator('#layer-regions')).toBeVisible();
  await page.click('#mode-practice');
  await expect(page.locator('.prov:not(.hidden)')).toHaveCount(110);
});

test('il pulsante per il caffè porta al PayPal in una nuova scheda', async ({ page }) => {
  await open(page, CHALLENGE);
  const links = page.locator('a.coffee');
  await expect(page.locator('.topbar a.coffee')).toBeInViewport();
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('href', 'https://paypal.me/mastercruelty');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
  }
  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await expect(page.locator('#result-modal a.coffee')).toBeVisible();
});

test('l\'aiuto compare alla prima visita e si chiude con Esc', async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('/');
  await expect(page.locator('#help-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#help-modal')).toBeHidden();
  await page.reload();
  await expect(page.locator('#help-modal')).toBeHidden();
  await page.close();
});

test('percorso ottimale: Perfetto, statistiche e condivisione', async ({ page }) => {
  await open(page, '/');
  const names = await page.evaluate(() =>
    shortestPath(game.start, game.end).slice(1, -1).map(s => DATA.areas[s].name));
  for (const n of names) await guess(page, n);

  await expect(page.locator('#result-modal')).toBeVisible();
  await expect(page.locator('#result-title')).toHaveText(/Perfetto/);
  await expect(page.locator('#next-puzzle')).toHaveText(/Prossimo puzzle tra \d\d:\d\d:\d\d/);
  const text = await page.evaluate(() => shareText());
  expect(text).toMatch(/^Travel Maps · Province Italiane #\d+ · Perfetto\n/);
  expect(text).toContain('🟩'.repeat(names.length));

  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('pi_stats_v1')));
  expect(stats).toMatchObject({ played: 1, won: 1, streak: 1, dist: { P: 1 } });
});

test('la partita quotidiana sopravvive al ricaricamento', async ({ page }) => {
  await open(page, '/');
  const sig = await page.evaluate(() => shortestPath(game.start, game.end)[1]);
  await page.evaluate(s => submitGuess(s), sig);
  await page.reload();
  await page.waitForFunction(() => game !== null);
  expect((await state(page)).moves).toEqual(['guess:' + sig]);

  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await expect(page.locator('#result-modal')).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => game !== null);
  await expect(page.locator('#btn-show-result')).toBeVisible();
  await expect(page.locator('#guess-input')).toBeDisabled();
  await page.click('#btn-show-result');
  await expect(page.locator('#result-title')).toHaveText(/arreso/);
});

test('autocompletamento: alias, apostrofi, sigle e ambiguità', async ({ page }) => {
  await open(page, CHALLENGE);

  await page.fill('#guess-input', 'reggio emilia');
  await expect(page.locator('#suggestions li').first()).toContainText("Reggio nell'Emilia");

  await page.fill('#guess-input', 'reggio');
  await expect(page.locator('#suggestions li')).toHaveCount(2);
  await page.press('#guess-input', 'Enter');
  await expect(page.locator('#message')).toContainText('Più province');
  expect((await state(page)).moves).toEqual([]);

  await guess(page, 'Fros');                       // prefisso univoco
  await guess(page, 'laquila');
  await guess(page, "l'aquila");                   // stessa provincia: rifiutata
  await expect(page.locator('#message')).toContainText('già stata inserita');
  await guess(page, 'rm');                         // sigla
  await guess(page, 'forlì');                      // accento
  expect((await state(page)).moves).toEqual(['guess:FR', 'guess:AQ', 'guess:RM', 'guess:FC']);

  await page.fill('#guess-input', 'Vit');
  await page.press('#guess-input', 'ArrowDown');
  await page.press('#guess-input', 'Enter');
  expect((await state(page)).moves.at(-1)).toBe('guess:VT');
});

test('input non valido o già usato non consuma tentativi', async ({ page }) => {
  await open(page, CHALLENGE);
  await guess(page, 'Atlantide');
  await expect(page.locator('#message')).toHaveText('Provincia non riconosciuta');
  await guess(page, 'Caserta');
  await expect(page.locator('#message')).toContainText('partenza');
  expect((await state(page)).moves).toEqual([]);
  await expect(page.locator('#guess-count')).toContainText('Tentativi rimasti: 7');
});

test('colori in base alla deviazione dal percorso ideale', async ({ page }) => {
  await open(page, CHALLENGE);
  await guess(page, 'Roma');
  await guess(page, 'Rieti');
  await guess(page, 'Trapani');
  await expect(page.locator('#p-RM')).toHaveClass(/g-ok/);
  await expect(page.locator('#p-RI')).toHaveClass(/g-near/);
  await expect(page.locator('#p-TP')).toHaveClass(/g-far/);
});

test('il suggerimento procede a livelli senza rivelare il nome', async ({ page }) => {
  await open(page, CHALLENGE);
  await guess(page, 'Frosinone');
  await guess(page, 'Roma');

  // 1° livello: contorno di Viterbo sulla mappa, senza nome
  await page.click('#btn-hint');
  await expect(page.locator('#p-VT')).toHaveClass(/hint/);
  await expect(page.locator('#message')).toContainText('contorno');
  await expect(page.locator('#message')).not.toContainText('Viterbo');
  await expect(page.locator('#layer-labels')).not.toContainText('Viterbo');
  await expect(page.locator('#layer-labels')).toContainText('?');
  await expect(page.locator('#guesses')).not.toContainText('Viterbo');
  await expect(page.locator('#guess-count')).toContainText('Tentativi rimasti: 4');
  await expect(page.locator('#btn-hint')).toContainText('Iniziali');

  // 2° livello: iniziali
  await page.click('#btn-hint');
  await expect(page.locator('#message .initials')).toHaveAttribute('aria-label', 'V______');
  await expect(page.locator('#message .blank')).toHaveCount(6);
  await expect(page.locator('#guesses .initials')).toHaveAttribute('aria-label', 'V______');
  await expect(page.locator('#guess-count')).toContainText('Tentativi rimasti: 3');

  // Altri tocchi: nessun costo
  await page.click('#btn-hint');
  await expect(page.locator('#guess-count')).toContainText('Tentativi rimasti: 3');

  await guess(page, 'Viterbo');
  await expect(page.locator('#layer-labels')).toContainText('Viterbo');
  await guess(page, 'Siena');
  await expect(page.locator('#result-title')).toHaveText(/Completato/);
  expect(await page.evaluate(() => shareText())).toContain('🟩🟩💡💡🟩🟩 (6/7)');
});

test('le iniziali mantengono spazi e apostrofi', async ({ page }) => {
  await open(page, CHALLENGE);
  expect(await page.evaluate(() => [initials('RE'), initials('AQ'), initials('BZ')]))
    .toEqual(["R_____ n___'E_____", "L'A_____", 'B______']);
});

test('un suggerimento salvato dalla versione precedente vale come iniziali', async ({ page }) => {
  await open(page, '/');
  await page.evaluate(() => {
    const sig = bestCompletion()[0].sig;
    localStorage.setItem('pi_daily_' + game.id, JSON.stringify({
      start: game.start, end: game.end, moves: [{ sigla: sig, type: 'hint' }], over: false, won: false, gaveUp: false,
    }));
  });
  await page.reload();
  await page.waitForFunction(() => game !== null);
  await expect(page.locator('#guesses .initials')).toHaveCount(1);
  await expect(page.locator('#btn-hint')).toContainText('già usate');
});

test('esaurire i tentativi fa perdere la partita', async ({ page }) => {
  await open(page, CHALLENGE);
  for (const n of ['Trapani', 'Palermo', 'Agrigento', 'Enna', 'Catania', 'Ragusa', 'Siracusa']) {
    await guess(page, n);
  }
  await expect(page.locator('#result-title')).toHaveText(/Tentativi esauriti/);
  await expect(page.locator('.prov.path-hl')).toHaveCount(6);
});

test('arrendersi richiede una conferma', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.click('#btn-giveup');
  await expect(page.locator('#btn-giveup')).toHaveText(/Sicuro/);
  expect((await state(page)).over).toBe(false);
  await page.click('#btn-giveup');
  await expect(page.locator('#result-title')).toHaveText(/arreso/);
});

test('la serie si azzera se si salta un giorno', async ({ page }) => {
  await open(page, '/');
  const id = await page.evaluate(() => dailyId());
  for (const [lastWonId, expected] of [[id - 1, 6], [id - 2, 1]]) {
    await page.evaluate(([last, today]) => {
      localStorage.clear();
      localStorage.setItem('pi_seen_help', 'true');
      localStorage.setItem('pi_stats_v1', JSON.stringify(
        { played: 5, won: 5, streak: 5, maxStreak: 5, dist: { P: 5 }, lastDailyId: last, lastWonId: last }));
    }, [lastWonId, id]);
    await page.reload();
    await page.waitForFunction(() => game !== null);
    await page.evaluate(() => {
      for (const s of shortestPath(game.start, game.end).slice(1, -1)) submitGuess(s);
    });
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('pi_stats_v1')));
    expect(s.streak).toBe(expected);
    expect(s.maxStreak).toBe(Math.max(5, expected));
  }
});

test('link sfida e modalità allenamento', async ({ page }) => {
  await open(page, CHALLENGE);
  await expect(page.locator('#puzzle-id')).toHaveText('Sfida');
  await expect(page.locator('#start-name')).toHaveText('Caserta');
  expect(await page.evaluate(() => shareText())).toContain('?da=CE&a=FI');

  await page.click('#mode-daily');
  await expect(page).toHaveURL(/\/$/);
  const daily = await state(page);
  expect(daily.mode).toBe('daily');

  await page.click('#mode-practice');
  await expect(page.locator('#puzzle-id')).toHaveText('Allenamento');
  await page.click('#mode-daily');
  const again = await state(page);
  expect([again.start, again.end]).toEqual([daily.start, daily.end]);
});

test('link sfida non valido apre il quotidiano', async ({ page }) => {
  await open(page, '/?da=XX&a=FI');
  expect((await state(page)).mode).toBe('daily');
});

test('zoom sulla partita e vista di tutta Italia', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.waitForTimeout(100);
  const zoomed = await page.evaluate(() => view[2]);
  await page.click('#btn-zoom');
  await page.waitForTimeout(800);
  const full = await page.evaluate(() => view[2]);
  expect(full).toBeGreaterThan(zoomed * 1.5);
});

test('su mobile la casella di input è visibile senza scorrere', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'solo mobile');
  await open(page, '/');
  const box = await page.locator('#guess-input').boundingBox();
  const vp = page.viewportSize();
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
});

test('toccare un suggerimento non preme il pulsante sottostante', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'solo touch');
  await open(page, CHALLENGE);
  await page.evaluate(() => {
    window.strayClicks = [];
    document.addEventListener('click', e => {
      if (!e.target.closest('#suggestions')) window.strayClicks.push(e.target.closest('[id]')?.id || e.target.tagName);
    }, true);
  });
  for (const [text, sig] of [['vit', 'VT'], ['ri', 'RI'], ['lat', 'LT']]) {
    await page.fill('#guess-input', text);
    await page.locator(`#suggestions li[data-sig="${sig}"]`).tap();
    await page.waitForTimeout(300);
    expect((await state(page)).moves.at(-1)).toBe('guess:' + sig);
  }
  expect(await page.evaluate(() => strayClicks)).toEqual([]);
  expect((await state(page)).moves.filter(m => m.startsWith('hint'))).toEqual([]);
  await expect(page.locator('#btn-giveup')).not.toHaveClass(/confirm/);
});

// ---------- Mappa Milano e Brianza ----------
// Duomo -> Monza: 6 confini, da Brera a Niguarda e poi Sesto San Giovanni.
const MI_CHALLENGE = '/?mappa=milano&da=MI01&a=108033';

test('la linguetta Milano carica comuni e quartieri con il loro quotidiano', async ({ page }) => {
  await open(page, '/');
  const italia = await state(page);
  await page.click('[data-map="milano"]');
  await page.waitForFunction(() => mapKey === 'milano' && game.mode === 'daily');
  await expect(page).toHaveURL(/\?mappa=milano$/);
  await expect(page.locator('.prov')).toHaveCount(187 + 88);
  await expect(page).toHaveTitle('Travel Maps · Milano e Brianza');
  await expect(page.locator('#guess-input')).toHaveAttribute('placeholder', 'Scrivi un comune o un quartiere…');
  await expect(page.locator('[data-map="milano"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.prov:not(.hidden)')).toHaveCount(2);
  await expect(page.locator('#guess-count')).toContainText('comuni o quartieri');

  await page.click('[data-map="italia"]');
  await page.waitForFunction(() => mapKey === 'italia');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.prov')).toHaveCount(110);
  const back = await state(page);
  expect([back.start, back.end]).toEqual([italia.start, italia.end]);
});

test('ogni mappa ha salvataggi e statistiche separati', async ({ page }) => {
  await open(page, '/?mappa=milano');
  await page.evaluate(() => {
    for (const s of shortestPath(game.start, game.end).slice(1, -1)) submitGuess(s);
  });
  await expect(page.locator('#result-title')).toHaveText(/Perfetto/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pi_milano_stats_v1')))).toMatchObject({ played: 1, won: 1 });
  expect(await page.evaluate(() => localStorage.getItem('pi_stats_v1'))).toBeNull();
  await page.keyboard.press('Escape');
  await page.click('#btn-stats');
  await expect(page.locator('#stats-map')).toHaveText('Milano');
  await page.keyboard.press('Escape');

  await page.click('[data-map="italia"]');
  await page.waitForFunction(() => mapKey === 'italia');
  expect((await state(page)).over).toBe(false);
  await expect(page.locator('#guess-input')).toBeEnabled();

  await page.click('[data-map="milano"]');
  await page.waitForFunction(() => mapKey === 'milano');
  expect((await state(page)).won).toBe(true);
});

test('Milano: anche le tratte che attraversano la città possono essere il quotidiano', async ({ page }) => {
  await open(page, '/?mappa=milano');
  expect(await page.evaluate(() => game.opt)).toBeGreaterThanOrEqual(4);
  const far = await page.evaluate(() => Math.max(...SIGLAS.map(s => Math.max(...Object.values(bfs(s))))));
  expect(far).toBeGreaterThan(12);
  expect(await page.evaluate(() => MAP.maxDist)).toBeGreaterThanOrEqual(far);
});

test('sfida su Milano: quartieri, testi e risultato', async ({ page }) => {
  await open(page, MI_CHALLENGE);
  await expect(page.locator('#puzzle-id')).toHaveText('Sfida');
  await expect(page.locator('#start-name')).toHaveText('Duomo');
  await expect(page.locator('#end-name')).toHaveText('Monza');
  await expect(page.locator('#guess-count')).toContainText('minimo 5 comuni o quartieri');

  await guess(page, 'Atlantide');
  await expect(page.locator('#message')).toHaveText('Comune o quartiere non riconosciuto');
  await guess(page, 'Milano');
  await expect(page.locator('#message')).toContainText('88 quartieri');
  expect((await state(page)).moves).toEqual([]);

  await guess(page, 'Brera');
  await guess(page, 'brera');
  await expect(page.locator('#message')).toContainText('è già stato inserito');
  await guess(page, 'niguarda');
  await guess(page, 'sesto s');
  expect((await state(page)).moves).toEqual(['guess:MI02', 'guess:MI14', 'guess:015209']);

  const share = await page.evaluate(() => shareText());
  expect(share).toMatch(/^Travel Maps · Milano e Brianza \(sfida\)/);
  expect(share).toContain('?mappa=milano&da=MI01&a=108033');

  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await expect(page.locator('#result-path')).toContainText('(5 comuni o quartieri)');
  await expect(page.locator('#layer-regions path')).toHaveCount(3);
});

test('i quartieri toccano i comuni che confinavano con Milano', async ({ page }) => {
  await open(page, MI_CHALLENGE);
  const outside = await page.evaluate(() => {
    const nil = SIGLAS.filter(s => s.startsWith('MI'));
    return [...new Set(nil.flatMap(s => NB[s]).filter(s => !s.startsWith('MI')))].sort();
  });
  expect(outside).toHaveLength(23);
  expect(outside).toContain('015209');       // Sesto San Giovanni
  expect(outside).toContain('015189');       // Rozzano
});

test('San Colombano al Lambro è collegato a San Zenone al Lambro', async ({ page }) => {
  await open(page, '/?mappa=milano&da=015191&a=015140');
  const link = page.locator('.sea');
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('data-a', '015191');
  await expect(link).toHaveAttribute('data-b', '015202');
  await expect(link.locator('use')).toHaveAttribute('href', '#l-strada');
  expect(await page.evaluate(() => shortestPath(game.start, game.end)[1])).toBe('015202');
  await page.click('#btn-help');
  await expect(page.locator('#help-links')).toContainText('San Colombano al Lambro');
  await expect(page.locator('#help-modal [data-u="one"]')).toHaveText('comune o quartiere');
});

// ---------- Germania ----------
test('Germania: 16 Länder, nomi italiani e tedeschi', async ({ page }) => {
  await open(page, '/?mappa=germania&da=BY&a=SH');
  await expect(page.locator('.prov')).toHaveCount(16);
  await expect(page.locator('#start-name')).toHaveText('Baviera');
  await expect(page.locator('#end-name')).toHaveText('Schleswig-Holstein');
  await expect(page.locator('#guess-input')).toHaveAttribute('placeholder', 'Scrivi un Land…');
  await guess(page, 'Thüringen');                 // nome tedesco, su un percorso ottimale
  await expect(page.locator('#p-TH')).toHaveClass(/g-ok/);
  await guess(page, 'assia');
  await guess(page, 'Niedersachsen');
  await expect(page.locator('#result-title')).toHaveText(/Completato/);
  expect((await state(page)).moves).toEqual(['guess:TH', 'guess:HE', 'guess:NI']);
});

test('Germania: il quotidiano è tra 3 e 5 confini', async ({ page }) => {
  await open(page, '/?mappa=germania');
  const opt = await page.evaluate(() => game.opt);
  expect(opt).toBeGreaterThanOrEqual(3);
  expect(opt).toBeLessThanOrEqual(5);
  expect(await page.evaluate(() => NB.BE)).toEqual(['BB']);
});

test('Germania: il selettore passa dai Länder ai distretti', async ({ page }) => {
  await open(page, '/');
  await expect(page.locator('#levels')).toBeHidden();
  await page.click('[data-map="germania"]');
  await page.waitForFunction(() => mapKey === 'germania');
  await expect(page.locator('#levels .level')).toHaveText(['Länder', 'Distretti']);
  await page.click('#levels [data-level="distretti"]');
  await page.waitForFunction(() => mapKey === 'distretti' && game.mode === 'daily');
  await expect(page).toHaveURL(/\?mappa=distretti$/);
  await expect(page.locator('.prov')).toHaveCount(400);
  await expect(page.locator('[data-map="germania"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#levels [data-level="distretti"]')).toHaveAttribute('aria-pressed', 'true');
  const opt = await page.evaluate(() => game.opt);
  expect(opt).toBeGreaterThanOrEqual(4);
  expect(opt).toBeLessThanOrEqual(7);

  // Cliccare la linguetta Germania non cambia il livello scelto.
  await page.click('[data-map="germania"]');
  expect(await page.evaluate(() => mapKey)).toBe('distretti');
  // Il selettore riporta al primo livello.
  await page.click('#levels [data-level="germania"]');
  await page.waitForFunction(() => mapKey === 'germania' && game.mode === 'daily');
  await expect(page.locator('#levels [data-level="germania"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.prov')).toHaveCount(16);
  await page.click('#levels [data-level="distretti"]');
  await page.waitForFunction(() => mapKey === 'distretti');
  await page.click('#btn-stats');
  await expect(page.locator('#stats-map')).toHaveText('Germania · Distretti');
});

test('Distretti: città e circondario omonimi sono distinti', async ({ page }) => {
  await open(page, '/?mappa=distretti&da=09162&a=09772');
  await expect(page.locator('#start-name')).toHaveText('München (città)');
  await page.fill('#guess-input', 'münchen');
  await expect(page.locator('#suggestions li')).toHaveCount(1);       // la città è già la partenza
  await expect(page.locator('#suggestions li')).toContainText('München (circondario)');
  await guess(page, 'Atlantide');
  await expect(page.locator('#message')).toHaveText('Distretto non riconosciuto');
  expect(await page.evaluate(() => NB['11000'])).toContain('12054');    // Berlino confina con Potsdam
});

// ---------- Mondo ----------
test('Mondo: nazioni, collegamenti fissi e isole senza confini', async ({ page }) => {
  await open(page, '/?mappa=mondo&da=PRT&a=POL');
  await expect(page.locator('.prov')).toHaveCount(199);
  await expect(page.locator('#start-name')).toHaveText('Portogallo');
  await expect(page.locator('.sea')).toHaveCount(3);
  expect(await page.evaluate(() => NB.GBR)).toEqual(expect.arrayContaining(['FRA', 'IRL']));
  expect(await page.evaluate(() => NB.JPN)).toEqual([]);

  await guess(page, 'Giappone');
  await expect(page.locator('#p-JPN')).toHaveClass(/g-none/);
  await guess(page, 'spagna');
  await guess(page, 'Francia');
  await guess(page, 'germania');
  await expect(page.locator('#result-title')).toHaveText(/Completato/);
  expect(await page.evaluate(() => shareText())).toContain('⬛🟩🟩🟩');
});

test('Mondo: il quotidiano non parte mai da un\'isola senza confini', async ({ page }) => {
  await open(page, '/?mappa=mondo');
  const s = await state(page);
  const counts = await page.evaluate(([a, b]) => [NB[a].length, NB[b].length], [s.start, s.end]);
  expect(counts[0]).toBeGreaterThan(0);
  expect(counts[1]).toBeGreaterThan(0);
  await page.click('#btn-help');
  await expect(page.locator('#legend-none')).toBeVisible();
});

test('Mondo: il selettore passa dalle nazioni alle regioni', async ({ page }) => {
  await open(page, '/?mappa=mondo');
  await expect(page.locator('#levels .level')).toHaveText(['Nazioni', 'Regioni']);
  await page.click('#levels [data-level="regioni"]');
  await page.waitForFunction(() => mapKey === 'regioni' && game.mode === 'daily');
  await expect(page).toHaveURL(/\?mappa=regioni$/);
  await expect(page.locator('[data-map="mondo"]')).toHaveAttribute('aria-selected', 'true');
  await page.click('#levels [data-level="mondo"]');                 // e si torna alle nazioni
  await page.waitForFunction(() => mapKey === 'mondo');
  await expect(page.locator('.prov')).toHaveCount(199);
  await page.click('#levels [data-level="regioni"]');
  await page.waitForFunction(() => mapKey === 'regioni' && game.mode === 'daily');
  const s = await state(page);
  const opt = await page.evaluate(() => game.opt);
  expect(opt).toBeGreaterThanOrEqual(6);
  expect(opt).toBeLessThanOrEqual(50);
  expect(await page.evaluate(([a, b]) => [NB[a].length > 0, NB[b].length > 0], [s.start, s.end])).toEqual([true, true]);
  await page.click('#btn-help');
  await expect(page.locator('#legend-none')).toBeVisible();
});

test('Regioni: nomi locali, collegamenti fissi e isole senza confini', async ({ page }) => {
  await open(page, '/?mappa=regioni&da=ITA-R09&a=DEU-1591');
  await expect(page.locator('#start-name')).toHaveText('Lombardia');
  await expect(page.locator('#end-name')).toHaveText('Baviera');
  await expect(page.locator('#guess-input')).toHaveAttribute('placeholder', 'Scrivi una regione…');
  expect(await page.evaluate(() => NB.SGP)).toEqual(['MYS-1143']);          // ponte di Johor
  expect(await page.evaluate(() => NB['GBR-R06'])).toContain('FRA-R01');    // tunnel della Manica
  expect(await page.evaluate(() => NB['ITA-R15'])).toEqual([]);             // Sicilia

  await guess(page, 'Germania');
  await expect(page.locator('#message')).toContainText('Qui si gioca con le regioni');
  await guess(page, 'Sicilia');
  await expect(page.locator('#p-ITA-R15')).toHaveClass(/g-none/);
  await guess(page, 'Trentino-Alto Adige');
  await guess(page, 'Tirol');                      // nome locale
  await expect(page.locator('#result-title')).toHaveText(/Completato/);
  expect((await state(page)).moves).toEqual(['guess:ITA-R15', 'guess:ITA-R17', 'guess:AUT-2329']);
});

// ---------- Percorso a fine partita ----------
test('arrendendosi si vede tutto il percorso ideale, che segue le aree già indovinate', async ({ page }) => {
  await open(page, CHALLENGE);
  await expect(page.locator('#layer-route > *')).toHaveCount(0);     // nessun aiuto durante la partita
  await guess(page, 'Latina');                                       // Caserta-Latina-Roma è ideale quanto Frosinone
  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await expect(page.locator('#result-modal')).toBeVisible();
  const path = await page.evaluate(() => idealPath());
  expect(path).toEqual(['CE', 'LT', 'RM', 'VT', 'SI', 'FI']);
  await expect(page.locator('#result-path')).toContainText('Caserta › Latina › Roma › Viterbo › Siena › Firenze');
  // sulla mappa: una tappa per area e una linea che le unisce
  await expect(page.locator('#layer-route .stop')).toHaveCount(path.length);
  expect((await page.locator('#layer-route .route').getAttribute('points')).split(' ')).toHaveLength(path.length);
  // le aree del percorso non indovinate sono evidenziate
  for (const s of ['RM', 'VT', 'SI']) await expect(page.locator(`#p-${s}`)).toHaveClass(/solution/);
});

// ---------- Suoni ----------
test('ogni esito ha il suo suono e il pulsante li spegne', async ({ page }) => {
  await open(page, CHALLENGE);
  const log = () => page.evaluate(() => soundLog.slice());
  await guess(page, 'Atlantide');
  await guess(page, 'Frosinone');
  await guess(page, 'Rieti');
  expect(await log()).toEqual(['error', 'g-ok', 'g-near']);

  // spenti: nessun suono, e la scelta resta salvata
  await page.click('#btn-sound');
  await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'false');
  await guess(page, 'Roma');
  expect(await log()).toEqual(['error', 'g-ok', 'g-near']);
  await page.reload();
  await page.waitForFunction(() => typeof game !== 'undefined' && game !== null);
  expect(await page.evaluate(() => soundOn)).toBe(false);
  await page.click('#btn-sound');
  expect(await log()).toEqual(['g-ok']);          // riaccendendo si sente un suono di prova
});

test('la partita perfetta finisce con il suono della vittoria', async ({ page }) => {
  await open(page, CHALLENGE);
  for (const n of ['Frosinone', 'Roma', 'Viterbo', 'Siena']) await guess(page, n);
  await expect(page.locator('#result-title')).toHaveText(/Perfetto/);
  expect(await page.evaluate(() => soundLog.slice())).toEqual(['g-ok', 'g-ok', 'g-ok', 'g-ok', 'perfect']);
  await expect(page.locator('#guesses li').first()).toHaveClass(/new/);
});

// ---------- Zoom a mano ----------
test('i pulsanti + e − ingrandiscono e rimpiccioliscono la mappa', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.waitForTimeout(700);                      // fine dell'animazione iniziale
  const w0 = await page.evaluate(() => view[2]);
  await page.click('#btn-zoom-in');
  const w1 = await page.evaluate(() => view[2]);
  expect(w1).toBeLessThan(w0 * 0.7);
  await page.click('#btn-zoom-out');
  await page.click('#btn-zoom-out');
  expect(await page.evaluate(() => view[2])).toBeGreaterThan(w0);
  // non si va oltre una volta e mezza la mappa intera
  for (let i = 0; i < 8; i++) await page.click('#btn-zoom-out');
  const max = await page.evaluate(() => fitToWrap(DATA.viewBox)[2] * 1.5);
  expect(await page.evaluate(() => view[2])).toBeLessThanOrEqual(max + 0.01);
});

test('trascinare sposta la mappa e la rotella ingrandisce dove punta il cursore', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.waitForTimeout(700);
  const box = await page.locator('#map').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const before = await page.evaluate(() => view.slice());
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 60, cy + 30, { steps: 5 });
  await page.mouse.up();
  const after = await page.evaluate(() => view.slice());
  expect(after[0]).toBeLessThan(before[0]);            // trascinando a destra si vede più a ovest
  expect(after[2]).toBeCloseTo(before[2], 5);
  await expect(page.locator('#tooltip')).toBeHidden();  // il trascinamento non apre il nome

  await page.mouse.move(cx, cy);
  const target = await page.evaluate(([x, y]) => clientToMap(x, y), [cx, cy]);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => view[2])).toBeLessThan(after[2]);
  const still = await page.evaluate(([x, y]) => clientToMap(x, y), [cx, cy]);
  expect(still[0]).toBeCloseTo(target[0], -1);         // il punto sotto il cursore resta fermo
  expect(still[1]).toBeCloseTo(target[1], -1);

  // una nuova mossa riporta la vista sulla partita
  await guess(page, 'Frosinone');
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => view.map(n => n.toFixed(1)).join())).toBe(
    await page.evaluate(() => targetView().map(n => n.toFixed(1)).join()));
});

test('il pizzico a due dita ingrandisce e il tocco dopo un gesto non apre il nome', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.waitForTimeout(700);
  const w0 = await page.evaluate(() => view[2]);
  await page.evaluate(() => {
    const svg = $('map');
    const r = svg.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const fire = (type, id, x, y) => svg.dispatchEvent(new PointerEvent(type, {
      pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: id === 1 }));
    fire('pointerdown', 1, cx - 20, cy);
    fire('pointerdown', 2, cx + 20, cy);
    for (let d = 25; d <= 80; d += 5) { fire('pointermove', 1, cx - d, cy); fire('pointermove', 2, cx + d, cy); }
    fire('pointerup', 1, cx - 80, cy);
    fire('pointerup', 2, cx + 80, cy);
    svg.dispatchEvent(new MouseEvent('click', { clientX: cx, clientY: cy, bubbles: true }));
  });
  expect(await page.evaluate(() => view[2])).toBeLessThan(w0 / 3);    // dita da 40 a 160 px: circa 4x
  await expect(page.locator('#tooltip')).toBeHidden();
});

test('le terre fuori dal gioco sono grigie, ma non nel quotidiano a mappa nascosta', async ({ page }) => {
  await open(page, CHALLENGE);
  await expect(page.locator('#layer-context .context')).toHaveCount(1);
  await expect(page.locator('#layer-context')).toBeVisible();
  await open(page, '/');
  expect(await page.evaluate(() => game.mode)).toBe('daily');
  await expect(page.locator('#layer-context')).toBeHidden();
});

// ---------- Alpi ----------
test('Alpi: il selettore passa dalle regioni alle province e distretti', async ({ page }) => {
  await open(page, '/');
  await page.click('[data-map="alpi"]');
  await page.waitForFunction(() => mapKey === 'alpi' && game.mode === 'daily');
  await expect(page.locator('#levels .level')).toHaveText(['Regioni', 'Province e distretti']);
  await expect(page.locator('.prov')).toHaveCount(62);
  let opt = await page.evaluate(() => game.opt);
  expect(opt).toBeGreaterThanOrEqual(3);
  await page.click('#levels [data-level="alpiprovince"]');
  await page.waitForFunction(() => mapKey === 'alpiprovince' && game.mode === 'daily');
  await expect(page).toHaveURL(/\?mappa=alpiprovince$/);
  await expect(page.locator('[data-map="alpi"]')).toHaveAttribute('aria-selected', 'true');
  opt = await page.evaluate(() => game.opt);
  expect(opt).toBeGreaterThanOrEqual(4);
  // Nessun tetto alla distanza: anche le due aree più lontane possono essere un puzzle.
  const far = await page.evaluate(() => Math.max(...SIGLAS.map(s => Math.max(...Object.values(bfs(s))))));
  expect(far).toBeGreaterThan(12);
  expect(await page.evaluate(() => MAP.maxDist)).toBeGreaterThanOrEqual(far);
});

test('Alpi: regioni di nazioni diverse confinano', async ({ page }) => {
  await open(page, '/?mappa=alpi&da=IT-3&a=DE-2');
  await expect(page.locator('#start-name')).toHaveText('Lombardia');
  await expect(page.locator('#end-name')).toHaveText('Baviera');
  await guess(page, 'Graubünden');                 // nome tedesco del cantone dei Grigioni
  await guess(page, 'Vorarlberg');
  await expect(page.locator('#result-title')).toHaveText(/Perfetto/);
});

test('Alpi: province e distretti oltre confine, compresi quelli svizzeri', async ({ page }) => {
  await open(page, '/?mappa=alpiprovince&da=IT-CO&a=IT-BZ');
  await expect(page.locator('#start-name')).toHaveText('Como');
  expect(await page.evaluate(() => NB['IT-CO'])).toEqual(expect.arrayContaining(['CH-2105', 'CH-2106']));  // Lugano, Mendrisio
  expect(await page.evaluate(() => NB.LI)).toEqual(expect.arrayContaining(['CH-1724', 'AT-801']));          // Werdenberg, Bludenz
  expect(await page.evaluate(() => [area('AT-306').name, area('CH-1902').name])).toEqual(['Baden (Austria)', 'Baden (Svizzera)']);
  await guess(page, 'Sondrio');
  await expect(page.locator('#result-title')).toHaveText(/Perfetto/);
});

test('cinque linguette leggibili anche su mobile', async ({ page }) => {
  await open(page, '/');
  await expect(page.locator('.map-tab')).toHaveCount(5);
  for (const tab of await page.locator('.map-tab').all()) {
    const fits = await tab.evaluate(el => el.scrollWidth <= el.clientWidth + 1);
    expect(fits, await tab.textContent()).toBe(true);
  }
});

test('una mappa sconosciuta nell\'indirizzo apre l\'Italia', async ({ page }) => {
  await open(page, '/?mappa=atlantide');
  expect(await page.evaluate(() => mapKey)).toBe('italia');
  await expect(page.locator('.prov')).toHaveCount(110);
});

// ---------- Curiosità ----------
test('a partita vinta compaiono le curiosità su partenza e arrivo', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.evaluate(() => {
    factsCache.italia = {
      CE: { facts: ['Curiosità su Caserta.'], sources: ['https://example.org/ce'] },
      FI: { facts: ['Curiosità su Firenze.'], sources: ['javascript:alert(1)'] },
    };
  });
  for (const n of ['Frosinone', 'Roma', 'Viterbo', 'Siena']) await guess(page, n);
  const box = page.locator('#result-facts');
  await expect(box).toBeVisible();
  await expect(box).toContainText('Lo sapevi?');
  await expect(box.locator('.fact')).toHaveCount(2);
  await expect(box).toContainText('Curiosità su Caserta.');
  await expect(box.locator('a')).toHaveCount(1);
  await expect(box.locator('a')).toHaveAttribute('href', 'https://example.org/ce');
});

test('senza vittoria le curiosità non compaiono', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.evaluate(() => {
    factsCache.italia = { CE: { facts: ['Curiosità su Caserta.'], sources: ['https://example.org/ce'] } };
  });
  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await expect(page.locator('#result-modal')).toBeVisible();
  await expect(page.locator('#result-facts')).toBeHidden();
});

test('i file delle curiosità sono validi', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'basta una volta');
  const fs = require('fs');
  for (const map of ['italia', 'milano', 'germania', 'distretti', 'alpi', 'alpiprovince', 'mondo', 'regioni']) {
    const areas = JSON.parse(fs.readFileSync(`data/${map}.json`, 'utf8')).areas;
    const facts = JSON.parse(fs.readFileSync(`data/facts/${map}.json`, 'utf8'));
    for (const [id, entry] of Object.entries(facts)) {
      expect(areas[id], `${map}/${id} non esiste nella mappa`).toBeTruthy();
      expect(entry.facts.length, `${map}/${id}`).toBeGreaterThan(0);
      for (const f of entry.facts) expect(f.length, `${map}/${id}: ${f}`).toBeLessThanOrEqual(230);
      expect(entry.sources.length, `${map}/${id} senza fonte`).toBeGreaterThan(0);
      for (const s of entry.sources) expect(s, `${map}/${id}`).toMatch(/^https?:\/\//);
    }
  }
});

// ---------- Tappa obbligata ----------
test('con la tappa il percorso deve passare da lì', async ({ page }) => {
  await open(page, '/?da=CE&a=FI&via=AQ');
  await expect(page.locator('#via-box')).toBeVisible();
  await expect(page.locator('#via-name')).toHaveText("L'Aquila");
  await expect(page.locator('#p-AQ')).toHaveClass(/via/);
  expect(await page.evaluate(() => [game.via, game.needed])).toEqual(['AQ', 4]);
  await guess(page, "L'Aquila");
  await expect(page.locator('#message')).toContainText('è già la tappa');
  // Frosinone porta alla tappa; Roma sarebbe ideale senza tappa ma qui è comunque sul secondo tratto
  await guess(page, 'Frosinone');
  await guess(page, 'Rieti');
  await guess(page, 'Perugia');
  expect((await state(page)).over).toBe(false);
  await guess(page, 'Arezzo');
  await expect(page.locator('#result-title')).toHaveText('Perfetto!');
  await expect(page.locator('#result-sub')).toContainText("Caserta → L'Aquila → Firenze");
  await expect(page.locator('#result-path .step.via')).toHaveText("L'Aquila");
  expect(await page.evaluate(() => gameUrl(true))).toContain('via=AQ');
});

test('una tappa non valida nel link viene ignorata', async ({ page }) => {
  await open(page, '/?da=CE&a=FI&via=XX');
  expect(await page.evaluate(() => game.via)).toBe(null);
  await expect(page.locator('#via-box')).toBeHidden();
  await open(page, '/?da=CE&a=FI&via=CE');
  expect(await page.evaluate(() => game.via)).toBe(null);
});

// ---------- Durata dell'allenamento ----------
test('in allenamento si sceglie la durata e la tappa', async ({ page }) => {
  await open(page, '/');
  await expect(page.locator('#practice-opts')).toBeHidden();
  await page.click('#mode-practice');
  await expect(page.locator('#practice-opts')).toBeVisible();
  await expect(page.locator('#len-opts [data-len="any"]')).toHaveAttribute('aria-pressed', 'true');
  for (const len of ['short', 'long']) {
    await page.click(`#len-opts [data-len="${len}"]`);
    await expect(page.locator(`#len-opts [data-len="${len}"]`)).toHaveAttribute('aria-pressed', 'true');
    for (let i = 0; i < 4; i++) {
      const [opt, band] = await page.evaluate(l => { newPractice(); return [game.opt, lengthBands()[l]]; }, len);
      expect(opt).toBeGreaterThanOrEqual(band[0]);
      expect(opt).toBeLessThanOrEqual(band[1]);
    }
  }
  await page.click('#btn-via');
  await expect(page.locator('#btn-via')).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 4; i++) {
    const g = await page.evaluate(() => {
      newPractice();
      return { via: game.via, needed: game.needed, opt: game.opt,
               valid: viaIsValid(game.start, game.end, game.via, game.distStart, game.distEnd, game.distVia) };
    });
    expect(g.via).toBeTruthy();
    expect(g.valid).toBe(true);
    expect(g.needed).toBe(g.opt - 2);
  }
  await expect(page.locator('#via-box')).toBeVisible();
  // le preferenze restano dopo il ricaricamento
  await page.reload();
  await page.click('#mode-practice');
  await expect(page.locator('#btn-via')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#len-opts [data-len="long"]')).toHaveAttribute('aria-pressed', 'true');
});

test('le durate esistono su tutte le mappe', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'basta una volta');
  await open(page, '/');
  for (const key of ['italia', 'milano', 'germania', 'distretti', 'alpi', 'alpiprovince', 'mondo', 'regioni']) {
    const bands = await page.evaluate(async k => { await loadData(k); return lengthBands(); }, key);
    for (const l of ['short', 'mid', 'long']) {
      expect(bands[l][0], `${key} ${l}`).toBeLessThanOrEqual(bands[l][1]);
    }
    expect(bands.short[1]).toBeLessThan(bands.mid[0]);
    expect(bands.mid[1]).toBeLessThan(bands.long[0]);
  }
});

// ---------- Direzione ----------
test('la direzione è gratuita, indica il prossimo passo e si conta nel risultato', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.click('#btn-compass');
  await expect(page.locator('#message')).toContainText(/Il prossimo passo utile è a (nord|nord-ovest|ovest) di Caserta/);
  await expect(page.locator('#layer-route .compass')).toHaveCount(1);
  await page.click('#btn-compass');                       // stesso passo: non si conta due volte
  expect(await page.evaluate(() => [game.compassUses, game.moves.length])).toEqual([1, 0]);
  await guess(page, 'Frosinone');
  await expect(page.locator('#layer-route .compass')).toHaveCount(0);
  await page.click('#btn-compass');
  await expect(page.locator('#message')).toContainText('di Frosinone');
  for (const n of ['Roma', 'Viterbo', 'Siena']) await guess(page, n);
  await expect(page.locator('#result-title')).toHaveText('Perfetto!');
  await expect(page.locator('#result-sub')).toContainText('direzione ×2');
  expect(await page.evaluate(() => shareText())).toContain('🟩🟩🟩🟩 (4/7) 🧭×2');
});

// ---------- Archivio ----------
test("l'archivio rigioca i quotidiani passati e ne ricorda l'esito", async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-10T10:00:00'));
  await open(page, '/');
  const past = await page.evaluate(() => ({ id: game.id, start: game.start, end: game.end }));
  await page.clock.setFixedTime(new Date('2026-03-15T10:00:00'));
  await open(page, `/?giorno=${past.id}`);
  const s = await page.evaluate(() => ({ id: game.id, start: game.start, end: game.end, mode: game.mode }));
  expect(s).toEqual({ ...past, mode: 'archive' });
  await expect(page.locator('#puzzle-id')).toContainText(`#${past.id} · 10 mar 2026`);
  await expect(page.locator('#mode-archive')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.prov:not(.hidden)')).toHaveCount(2);              // mappa nascosta come nel quotidiano
  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await expect(page.locator('#result-modal')).toBeVisible();
  expect(await page.evaluate(() => shareText())).toContain(`giorno=${past.id}`);
  await page.click('#result-modal .close');

  await page.click('#mode-archive');
  await expect(page.locator('#archive-modal')).toBeVisible();
  await expect(page.locator('#archive-month')).toHaveText('marzo 2026');
  await expect(page.locator(`#archive-grid [data-id="${past.id}"]`)).toHaveClass(/r-x/);
  await expect(page.locator('#archive-grid .today')).toHaveText('15');
  await expect(page.locator('#archive-grid button')).toHaveCount(15);           // dal primo al 15 marzo
  await expect(page.locator('#archive-next')).toBeDisabled();
  await page.click('#archive-prev');
  await expect(page.locator('#archive-month')).toHaveText('febbraio 2026');
  // i quotidiani passati non entrano nelle statistiche
  expect(await page.evaluate(() => loadStats().played)).toBe(0);

  await page.click('#archive-grid [data-id]:has-text("3")');
  expect(await page.evaluate(() => [game.mode, dateOfId(game.id).getDate()])).toEqual(['archive', 3]);
  expect(page.url()).toContain('giorno=');
  await page.click('#mode-daily');
  expect(await page.evaluate(() => game.mode)).toBe('daily');
  expect(page.url()).not.toContain('giorno=');
});

test("l'esito dei vecchi quotidiani salvati passa nell'archivio", async ({ page }) => {
  await open(page, '/');
  await page.evaluate(() => {
    const old = dailyId() - 20;
    localStorage.setItem('pi_daily_' + old, JSON.stringify({ start: 'TO', end: 'BA', moves: [], over: true, won: true, gaveUp: false }));
  });
  await page.reload();
  await page.waitForFunction(() => game !== null);
  const r = await page.evaluate(() => [loadResults()[dailyId() - 20], localStorage.getItem('pi_daily_' + (dailyId() - 20))]);
  expect(r).toEqual(['V', null]);
});

// ---------- Traguardi ----------
test('vincere sblocca traguardi e colora le aree visitate', async ({ page }) => {
  await open(page, CHALLENGE);
  for (const n of ['Frosinone', 'Roma', 'Viterbo', 'Siena']) await guess(page, n);
  await expect(page.locator('#result-badges')).toBeVisible();
  await expect(page.locator('#result-badges')).toContainText('Prima tappa');
  await expect(page.locator('#result-badges')).toContainText('Rotta perfetta');
  await page.click('#result-modal .close');
  await page.click('#btn-stats');
  await expect(page.locator('#badges .badge.got')).toHaveCount(2);
  await expect(page.locator('#badges-count')).toHaveText(/^2\/\d+$/);
  await expect(page.locator('#explore-count')).toHaveText('6/110 province');
  await expect(page.locator('#explore-map .xp')).toHaveCount(110);
  await expect(page.locator('#explore-map .xp.seen')).toHaveCount(6);
  // una seconda partita uguale non risblocca nulla
  await page.click('#stats-modal .close');
  await page.evaluate(() => startGame('practice', { fixed: { start: 'CE', end: 'FI' } }));
  for (const n of ['Frosinone', 'Roma', 'Viterbo', 'Siena']) await guess(page, n);
  await expect(page.locator('#result-modal')).toBeVisible();
  await expect(page.locator('#result-badges')).toBeHidden();
  expect(await page.evaluate(() => loadRecord().wins)).toBe(2);
});

// ---------- Link sfida ----------
test('il link sfida funziona su tutte le mappe', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'basta una volta');
  await open(page, '/');
  for (const key of ['italia', 'milano', 'germania', 'distretti', 'alpi', 'alpiprovince', 'mondo', 'regioni']) {
    const pair = await page.evaluate(async k => {
      await loadData(k);
      const a = SIGLAS.find(s => NB[s].length > 1);
      const d = bfs(a);
      return [a, SIGLAS.find(s => d[s] === 3)];
    }, key);
    await open(page, `/?mappa=${key}&da=${encodeURIComponent(pair[0])}&a=${encodeURIComponent(pair[1])}`);
    const g = await page.evaluate(() => [mapKey, game.mode, game.start, game.end, gameUrl(true)]);
    expect(g.slice(0, 4)).toEqual([key, 'practice', ...pair]);
    if (key !== 'italia') expect(g[4]).toContain(`mappa=${key}`);
  }
});

test('il pulsante sfida copia un link con la stessa tratta', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '/?da=CE&a=FI&via=AQ');
  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await page.evaluate(() => { navigator.share = undefined; });
  await page.click('#btn-challenge');
  await expect(page.locator('#share-ok')).toContainText('Link della sfida copiato');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("Caserta → L'Aquila → Firenze");
  expect(text).toMatch(/\?da=CE&a=FI&via=AQ$/);
});

// ---------- App installabile ----------
test('manifest, icone e anteprima dei link sono pubblicati', async ({ page, request }) => {
  await open(page, '/');
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) expect((await request.get('/' + icon.src)).ok()).toBe(true);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  const og = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(og).toMatch(/\/og\.png$/);
  expect((await request.get('/og.png')).ok()).toBe(true);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /Alpi/);
});

test('dopo la prima visita il gioco si apre anche senza rete', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'basta una volta');
  await open(page, '/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => typeof game !== 'undefined' && game !== null);
  await expect(page.locator('.prov')).toHaveCount(110);
  await context.setOffline(false);
});

// ---------- Calendario fissato ----------
test('ogni mappa ha un calendario valido, e i Länder non si ripetono spesso', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'basta una volta');
  test.setTimeout(90_000);
  for (const key of ['italia', 'milano', 'germania', 'distretti', 'alpi', 'alpiprovince', 'mondo', 'regioni']) {
    await open(page, `/?mappa=${key}`);
    const r = await page.evaluate(() => {
      const bad = [];
      CALENDAR.daily.forEach((line, i) => { if (puzzleLine(dailyPuzzle(i + 1)) !== line.split(' ').map(x => x.startsWith('-') ? '-' + canon(x.slice(1)) : canon(x)).join(' ')) bad.push(i + 1); });
      CALENDAR.trips.forEach((line, i) => { if (tripStops(i + 1).join(' ') !== line) bad.push('viaggio ' + (i + 1)); });
      return { bad, days: CALENDAR.daily.length, distinct: new Set(CALENDAR.daily.slice(1099, 1099 + 365)).size };
    });
    expect(r.bad, key).toEqual([]);
    expect(r.days, key).toBeGreaterThanOrEqual(2557);
    expect(r.distinct, key).toBeGreaterThan(key === 'germania' ? 140 : 300);
  }
});

// ---------- Cartografia ----------
test('la Crimea è in Ucraina e le isole lontane sono sulla mappa', async ({ page }) => {
  await open(page, '/?mappa=mondo&da=PRT&a=POL');
  const inside = await page.evaluate(() => {
    const has = (sigla, lon, lat) => {
      const [x, y] = project(lon, lat), pt = $('map').createSVGPoint();
      pt.x = x; pt.y = y;
      return $('p-' + sigla).isPointInFill(pt);
    };
    return { crimeaUA: has('UKR', 34.3, 45.3), crimeaRU: has('RUS', 34.3, 45.3), kaliningrad: has('RUS', 21.3, 54.7), sachalin: has('RUS', 142.9, 50.5) };
  });
  expect(inside).toEqual({ crimeaUA: true, crimeaRU: false, kaliningrad: true, sachalin: true });
  await page.click('#btn-help');
  await page.click('.more summary');
  await expect(page.locator('#help-links')).toContainText('Crimea');
});

test('reticolo e scala grafica; rilievi e città solo a fine partita', async ({ page }) => {
  await open(page, CHALLENGE);
  expect(await page.locator('#layer-grid .grat').count()).toBeGreaterThan(0);
  await expect(page.locator('#scale')).toHaveText(/^\d+ km$/);
  await expect(page.locator('#btn-detail')).toBeHidden();
  await expect(page.locator('#layer-dlabels .dl')).toHaveCount(0);
  await guess(page, 'Frosinone'); await guess(page, 'Roma'); await guess(page, 'Viterbo'); await guess(page, 'Siena');
  await expect(page.locator('#result-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-detail')).toBeVisible();
  await expect.poll(() => page.locator('#layer-detail .river').count()).toBeGreaterThan(0);
  await page.click('#btn-detail');
  await expect(page.locator('#btn-detail')).toHaveAttribute('aria-pressed', 'false');
});

// ---------- Aspetto ----------
test('mappa e campo di testo stanno nella stessa schermata', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'mobile') await page.setViewportSize({ width: 360, height: 640 });
  for (const key of ['italia', 'regioni', 'germania']) {
    await open(page, `/?mappa=${key}`);
    const r = await page.evaluate(() => ({ input: $('guess-input').getBoundingClientRect().bottom, h: innerHeight, over: document.documentElement.scrollWidth - innerWidth }));
    expect(r.input, key).toBeLessThanOrEqual(r.h);
    expect(r.over, key).toBeLessThanOrEqual(0);
  }
});

test('dopo un suggerimento la mappa è di nuovo in vista', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.click('#btn-hint');
  await expect.poll(() => page.evaluate(() => $('map-wrap').getBoundingClientRect().top >= 0)).toBe(true);
});

test('gli esiti hanno anche un segno scritto', async ({ page }) => {
  await open(page, CHALLENGE);
  await guess(page, 'Frosinone');
  await guess(page, 'Torino');
  await expect(page.locator('#guesses .mark').nth(1)).toHaveText('✓');
  await expect(page.locator('#guesses .mark').nth(0)).toHaveText(/^\+\d+$/);
});

test('il tema scelto resta dopo aver riaperto la pagina', async ({ page }) => {
  await open(page, '/');
  await page.click('#btn-settings');
  await page.click('#theme-opts [data-theme="dark"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

// ---------- Divieto, ripasso, continenti ----------
test('un divieto si aggira e non si può nominare', async ({ page }) => {
  await open(page, '/?mappa=mondo&da=DEU&a=CHN&no=RUS');
  await expect(page.locator('#ban-name')).toHaveText('Russia');
  expect(await page.evaluate(() => idealPath().includes('RUS'))).toBe(false);
  await guess(page, 'Russia');
  expect((await state(page)).moves).toEqual([]);
  await expect(page.locator('#message')).toContainText('Russia');
});

test('allenamento con divieto: il percorso è più lungo di quello libero', async ({ page }) => {
  await open(page, '/?mappa=mondo&da=PRT&a=POL');
  await page.click('#btn-ban');
  const r = await page.evaluate(() => {
    const p = { ban: game.ban, with: bfs(game.start)[game.end] };
    setBan(null); p.free = bfs(game.start)[game.end]; setBan(p.ban);
    return p;
  });
  expect(r.ban).toBeTruthy();
  expect(r.with).toBeGreaterThan(r.free);
});

test('il ripasso propone le aree mancate', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.click('#btn-giveup');
  await page.click('#btn-giveup');
  await expect(page.locator('#result-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('#btn-stats');
  await expect(page.locator('#review-list')).toContainText('Frosinone');
  await page.click('#btn-review-now');
  const r = await page.evaluate(() => ({ review: game.review, missed: Object.keys(loadRecord().missed), mode: game.mode }));
  expect(r.mode).toBe('practice');
  expect(r.missed).toContain(r.review);
});

test('le regioni del mondo si possono limitare a un continente', async ({ page }) => {
  await open(page, '/?mappa=regioni');
  await page.click('#mode-practice');
  await page.selectOption('#cont-select', { label: 'Europa' });
  for (let i = 0; i < 5; i++) {
    const c = await page.evaluate(() => { newPractice(); return [area(game.start).continent, area(game.end).continent]; });
    expect(c).toEqual(['Europa', 'Europa']);
  }
});

// ---------- Confronto e viaggio ----------
test('a fine partita si confrontano il proprio percorso e quello ideale', async ({ page }) => {
  await open(page, CHALLENGE);
  for (const n of ['Frosinone', "L'Aquila", 'Rieti', 'Viterbo', 'Siena']) await guess(page, n);
  await expect(page.locator('#result-modal')).toBeVisible();
  await expect(page.locator('#result-path .cmp.mine')).toContainText('Rieti');
  await expect(page.locator('#result-path .cmp.ideal')).toContainText('Roma');
  await expect(page.locator('#result-path .cmp-notes')).toBeVisible();
});

test('il viaggio unisce sette tratte con un solo punteggio', async ({ page }) => {
  await open(page, '/?viaggio=1');
  await expect(page.locator('#trip-bar .sq')).toHaveCount(7);
  let previous = null;
  for (let leg = 0; leg < 7; leg++) {
    const s = await state(page);
    expect(s.mode).toBe('trip');
    if (previous) expect(s.start).toBe(previous);
    previous = s.end;
    await page.evaluate(() => { for (const x of idealPath().slice(1, -1)) submitGuess(x); });
    if (leg === 3) { await page.reload(); await page.waitForFunction(() => game && game.leg === 3 && game.over); }
    if (leg < 6) await page.evaluate(() => nextGame());
  }
  await expect(page.locator('#result-trip')).toContainText('Viaggio completato: perfetto');
  expect(await page.evaluate(() => loadRecord().tripsDone)).toBe(1);
});

// ---------- Copia dei progressi ----------
test('i progressi si esportano e si reimportano', async ({ page }) => {
  await open(page, CHALLENGE);
  await page.evaluate(() => { for (const x of idealPath().slice(1, -1)) submitGuess(x); });
  const before = await page.evaluate(() => loadRecord().wins);
  await expect(page.locator('#result-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('#btn-settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export')]);
  const file = await download.path();
  await page.evaluate(() => { store.keys().filter(k => k.startsWith('pi_')).forEach(k => store.remove(k)); });
  await page.setInputFiles('#import-file', { name: 'altro.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.locator('#import-note')).toContainText('non contiene progressi');
  await page.setInputFiles('#import-file', file);
  await expect(page.locator('#btn-import-ok')).toBeVisible();
  await Promise.all([page.waitForEvent('load'), page.click('#btn-import-ok')]);
  await page.waitForFunction(() => typeof game !== 'undefined' && game !== null);
  expect(await page.evaluate(() => loadRecord().wins)).toBe(before);
});
