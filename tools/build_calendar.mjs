// Fissa i puzzle quotidiani e i viaggi settimanali in data/calendar/<mappa>.json:
// `node tools/build_calendar.mjs [ultimo giorno, es. 2030-12-31] [mappe…]`.
//
// Le righe già scritte non cambiano mai: si aggiungono solo quelle mancanti.
// Così si può correggere una mappa senza toccare i puzzle usciti o già previsti.
// Ogni riga è "partenza arrivo [tappa | -divieto]"; un viaggio è l'elenco delle sue 8 soste.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('@playwright/test');
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = 4199;
const until = process.argv[2] || '2030-12-31';
const only = process.argv.slice(3);
const NO_REPEAT = 365;       // una tratta non torna prima di tanti giorni, se la mappa lo permette

const server = spawn(process.execPath, [join(ROOT, 'tools/serve.mjs'), String(PORT)]);
await new Promise(r => server.stdout.once('data', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
mkdirSync(join(ROOT, 'data/calendar'), { recursive: true });

async function build(key) {
  const file = join(ROOT, 'data/calendar', `${key}.json`);
  const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { daily: [], trips: [] };
  if (!existsSync(file)) writeFileSync(file, JSON.stringify(old));       // il gioco lo richiede per avviarsi
  const page = await browser.newPage();
  await page.goto(`http://localhost:${PORT}/?mappa=${key}`);
  await page.waitForFunction(() => game);
  const next = await page.evaluate(({ old, until, NO_REPEAT }) => {
    setBan(null);
    const [y, m, d] = until.split('-').map(Number);
    const last = idOfDate(new Date(y, m - 1, d));
    const daily = old.daily.slice(), trips = old.trips.slice();
    // la stessa tratta vale nei due versi
    const keyOf = (line) => { const [a, b, via = ''] = line.split(' '); return [a, b].sort().join(' ') + ' ' + via; };
    const lastSeen = new Map(daily.map((l, i) => [keyOf(l), i]));
    for (let i = daily.length; i < last; i++) {
      const rng = mulberry32(dailySeed(i + 1));
      let best = null, age = -1;
      for (let t = 0; t < 60 && age < NO_REPEAT; t++) {
        const p = pickDaily(rng);
        const line = puzzleLine(p);
        const seen = lastSeen.get(keyOf(line));
        const a = seen === undefined ? Infinity : i - seen;
        if (a > age) { best = line; age = a; }
      }
      daily.push(best);
      lastSeen.set(keyOf(best), i);
    }
    const weeks = Math.floor((dayNumber(new Date(y, m - 1, d)) - dayNumber(TRIP_EPOCH)) / 7) + 1;
    for (let w = trips.length + 1; w <= weeks; w++) trips.push(pickTrip(mulberry32(w * 7919 + MAP.seedOffset)).join(' '));
    return { daily, trips };
  }, { old, until, NO_REPEAT });
  old.daily.forEach((l, i) => { if (next.daily[i] !== l) throw new Error(`${key}: il puzzle ${i + 1} è cambiato`); });
  writeFileSync(file, JSON.stringify(next).replace(/","/g, '",\n"') + '\n');
  await page.close();
  console.log(`${key}: ${next.daily.length} quotidiani (${next.daily.length - old.daily.length} nuovi), ${next.trips.length} viaggi`);
}

const all = ['italia', 'milano', 'germania', 'distretti', 'alpi', 'alpiprovince', 'mondo', 'regioni'];
try { await Promise.all((only.length ? only : all).map(build)); }
finally { await browser.close(); server.kill(); }
