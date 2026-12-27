'use strict';
// Versione di ogni file, scritta da tools/publish.mjs a ogni pubblicazione:
// un file cambia indirizzo solo quando cambia il suo contenuto, così le copie
// già scaricate restano valide. In sviluppo l'elenco è vuoto.
// Lo legge anche il service worker (sw.js).
const FILE_VERSIONS = {};
const OFFLINE_CACHE = 'travel-maps-files';
