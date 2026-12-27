'use strict';
// Copia locale del gioco, per aprirlo anche senza rete.
// Ogni file ha la sua versione nell'indirizzo (js/versions.js): dopo una
// pubblicazione si riscaricano solo i file cambiati, le altre mappe già
// salvate restano valide.
const VERSION = new URL(self.location.href).searchParams.get('v');
importScripts('js/versions.js' + (VERSION ? '?v=' + VERSION : ''));

const v = (url) => FILE_VERSIONS[url] ? `${url}?v=${FILE_VERSIONS[url]}` : url;
const published = Object.keys(FILE_VERSIONS).length > 0;
const CORE = ['data/italia.json', 'data/calendar/italia.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

// La pagina elenca da sé stile e script, con la loro versione.
async function pageFiles(cache) {
  const res = await fetch('./', { cache: 'no-cache' });
  if (!res.ok) return [];
  await cache.put('./', res.clone());
  return [...(await res.text()).matchAll(/(?:src|href)="((?:js\/[\w-]+\.js|style\.css)(?:\?v=\w+)?)"/g)].map(m => m[1]);
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(OFFLINE_CACHE);
    const files = [...await pageFiles(cache).catch(() => []), ...CORE.map(v)];
    await Promise.all(files.map(async (url) => {
      if (url.includes('?v=') && await cache.match(url)) return;      // già scaricato e non cambiato
      await cache.add(url).catch(() => null);
    }));
    await self.skipWaiting();
  })());
});

// Si tolgono le copie delle versioni superate e le cache del vecchio formato.
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('travel-maps-') && k !== OFFLINE_CACHE) await caches.delete(k);
    if (published) {
      const cache = await caches.open(OFFLINE_CACHE);
      const valid = new Set(Object.keys(FILE_VERSIONS).map(f => new URL(v(f), self.registration.scope).href));
      for (const req of await cache.keys()) if (new URL(req.url).searchParams.has('v') && !valid.has(req.url)) await cache.delete(req);
    }
    await self.clients.claim();
  })());
});

// Prima la rete, poi la copia: la pagina e i file senza versione restano aggiornati.
async function networkFirst(req, key = req) {
  const cache = await caches.open(OFFLINE_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}

// I file con la versione non cambiano mai: basta la copia, se c'è.
async function cacheFirst(req) {
  const cache = await caches.open(OFFLINE_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // qualunque indirizzo del gioco (?mappa=…, ?da=…) usa la stessa pagina
    e.respondWith(networkFirst(req, new URL('./', self.registration.scope).href));
  } else if (url.searchParams.has('v')) {
    e.respondWith(cacheFirst(req));
  } else {
    e.respondWith(networkFirst(req));
  }
});
