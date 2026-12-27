// Prepara la cartella da pubblicare: `node tools/publish.mjs [cartella]`.
// Ogni file riceve una versione ricavata dal suo contenuto: il browser riscarica
// solo ciò che è cambiato e non mescola mai file nuovi e vecchi.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = resolve(process.argv[2] || join(ROOT, '_site'));
const FILES = ['index.html', 'style.css', 'sw.js', 'manifest.webmanifest', 'og.png', 'icons', 'js', 'data'];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const f of FILES) cpSync(join(ROOT, f), join(OUT, f), { recursive: true });

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8);
const walk = (dir) => readdirSync(join(OUT, dir), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]).sort();

const VERSIONS_FILE = 'js/versions.js';
const versions = {};
for (const f of ['style.css', ...walk('js'), ...walk('data')]) {
  if (f !== VERSIONS_FILE) versions[f] = hash(readFileSync(join(OUT, f)));
}
// Il service worker cambia indirizzo quando cambia qualunque file, pagina compresa.
versions['sw.js'] = hash(JSON.stringify(versions) + readFileSync(join(OUT, 'sw.js')) + readFileSync(join(OUT, 'index.html')));
versions[VERSIONS_FILE] = versions['sw.js'];

const source = readFileSync(join(OUT, VERSIONS_FILE), 'utf8');
const filled = source.replace('const FILE_VERSIONS = {};', `const FILE_VERSIONS = ${JSON.stringify(versions)};`);
if (filled === source) throw new Error('js/versions.js: elenco delle versioni non trovato');
writeFileSync(join(OUT, VERSIONS_FILE), filled);

const page = readFileSync(join(OUT, 'index.html'), 'utf8')
  .replace(/(src|href)="(js\/[\w-]+\.js|style\.css)"/g, (_, attr, f) => `${attr}="${f}?v=${versions[f]}"`);
writeFileSync(join(OUT, 'index.html'), page);
console.log(`${Object.keys(versions).length} file in ${OUT}`);
