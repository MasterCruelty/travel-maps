'use strict';

// ---------- Mappa ----------
function buildMap() {
  $('layer-context').innerHTML = DATA.context ? `<path class="context" d="${DATA.context}"/>` : '';
  $('layer-prov').innerHTML = SIGLAS.map(s =>
    `<path class="prov" id="p-${s}" data-sig="${s}" d="${area(s).path}"/>`).join('');
  $('layer-regions').innerHTML = Object.values(DATA.groups).map(d =>
    `<path class="region" d="${d}"/>`).join('');
  // I collegamenti fissi hanno un simbolo disegnato; "em" segue il corpo del
  // testo del livello, quindi la dimensione resta la stessa a ogni ingrandimento.
  $('layer-sea').innerHTML = DATA.links.map(([a, b, icon]) => {
    const pa = area(a), pb = area(b);
    const mx = (pa.lx + pb.lx) / 2, my = (pa.ly + pb.ly) / 2;
    return `<g class="sea" data-a="${a}" data-b="${b}">` +
           `<line class="sea-edge" x1="${pa.lx}" y1="${pa.ly}" x2="${pb.lx}" y2="${pb.ly}"/>` +
           `<g class="link-icon" transform="translate(${mx} ${my})"><circle r=".78em"/>` +
           `<use href="#l-${icon}" x="-.5em" y="-.5em" width="1em" height="1em"/></g></g>`;
  }).join('');
}

function showTooltip(e) {
  const sig = e.target.dataset && e.target.dataset.sig;
  const tip = $('tooltip');
  if (!sig || !game || !revealedList().includes(sig)) { tip.hidden = true; return; }
  const p = area(sig);
  tip.innerHTML = nameHidden(sig)
    ? 'Prossimo passo suggerito'
    : `${esc(p.name)} <small>${esc(p.group)}</small>`;
  const rect = $('map-wrap').getBoundingClientRect();
  tip.style.left = (e.clientX - rect.left) + 'px';
  tip.style.top = (e.clientY - rect.top) + 'px';
  tip.hidden = false;
}
function hideTooltip() { $('tooltip').hidden = true; }

// Nel quotidiano in corso la mappa è nascosta: si vedono solo le aree già
// scoperte. A fine partita (e in allenamento) compare tutta la mappa.
const isFogged = () => (isDailyLike() || game.mode === 'trip') && !game.over;

function paintMap() {
  const route = game.over ? idealPath() : [];
  const solution = new Set(route);
  const fog = isFogged();
  const shown = new Set(revealedList());
  $('map').classList.toggle('fog', fog);
  for (const g of $('layer-sea').children) {
    g.classList.toggle('hidden', fog && !(shown.has(g.dataset.a) && shown.has(g.dataset.b)));
  }
  for (const sig of SIGLAS) {
    const cls = ['prov'];
    if (fog && !shown.has(sig)) cls.push('hidden');
    if (sig === game.start) cls.push('start');
    else if (sig === game.end) cls.push('end');
    else if (sig === game.via) cls.push('via');
    else if (BAN.has(sig)) cls.push('ban');
    else {
      const g = game.moves.find(m => m.sigla === sig && m.type === 'guess');
      if (g) cls.push(g.color);
      else if (isHinted(sig)) cls.push('hint');
      else if (solution.has(sig)) cls.push('solution');
    }
    if (solution.has(sig)) cls.push('path-hl');
    $('p-' + sig).setAttribute('class', cls.join(' '));
  }
  // A fine partita una linea tratteggiata unisce le aree del percorso ideale.
  // Se è diverso, sotto c'è quello di chi ha giocato.
  const own = game.over ? playerPath() : [];
  const mine = own.join() !== route.join() ? own : [];
  const pt = (s) => `${area(s).lx},${area(s).ly}`;
  $('layer-route').innerHTML = (route.length < 2 ? '' :
    (mine.length ? `<polyline class="route-mine" points="${mine.map(pt).join(' ')}"/>` : '') +
    `<polyline class="route" points="${route.map(pt).join(' ')}"/>` +
    route.map(s => `<path class="stop" d="M${pt(s)}h0"/>`).join('')) + compassArrow();
  // Ordine di priorità: partenza, arrivo, tappa, a fine partita il percorso
  // ideale, poi le mosse dalla più recente.
  const order = [...new Set([...endpoints(), ...route, ...game.moves.map(m => m.sigla).reverse(), ...shown])];
  // Accanto al nome l'esito della scelta, leggibile anche senza i colori.
  $('layer-labels').innerHTML = order.map(s => {
    const p = area(s);
    const mark = isGuessed(s) ? ` <tspan class="sym">${outcomeOf(s).sym}</tspan>` : '';
    return `<text class="label" data-s="${s}" x="${p.lx}" y="${p.ly}">${nameHidden(s) ? '?' : esc(shortName(s))}${mark}</text>`;
  }).join('') + (game.ban ? `<text class="label ban-label" x="${area(game.ban).lx}" y="${area(game.ban).ly}">✕ ${esc(banName(game.ban))}</text>` : '');
  // Segnaposto a dimensione fissa: compaiono quando l'area è troppo piccola per vedersi.
  $('layer-pins').innerHTML = [[game.start, 'start'], [game.end, 'end'], [game.via, 'via']].filter(([s]) => s).map(([s, cls]) =>
    `<g class="pin ${cls}" data-s="${s}" transform="translate(${area(s).lx} ${area(s).ly})">` +
    '<path d="M0 0C-2.5-7-8.5-10-8.5-17a8.5 8.5 0 1 1 17 0C8.5-10 2.5-7 0 0z"/><circle cy="-17" r="3.2"/></g>').join('');
  renderDetail();
  updateLabelSize();
}

// La freccia della direzione parte da un'area già nota e punta verso il
// prossimo passo utile, fermandosi a metà strada per non rivelarlo.
function compassArrow() {
  if (!game.compass || game.over) return '';
  const a = area(game.compass.from), b = area(game.compass.to);
  const dx = b.lx - a.lx, dy = b.ly - a.ly;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  // misure in pixel dello schermo, così la freccia si vede a ogni ingrandimento
  const upp = (view ? view[2] : DATA.viewBox[2]) / ($('map-wrap').clientWidth || 500);
  const s0 = 16 * upp, L = 78 * upp;
  const x0 = a.lx + ux * s0, y0 = a.ly + uy * s0;
  const tx = a.lx + ux * L, ty = a.ly + uy * L;
  const h = 20 * upp, w = 7.5 * upp;
  const bx = tx - ux * h, by = ty - uy * h;
  const n = (v) => v.toFixed(2);
  const shaft = `x1="${n(x0)}" y1="${n(y0)}" x2="${n(bx)}" y2="${n(by)}"`;
  return `<g class="compass"><line class="compass-halo" ${shaft}/><line class="compass-shaft" ${shaft}/>` +
    `<polygon class="compass-head" points="${n(tx)},${n(ty)} ${n(bx - uy * w)},${n(by + ux * w)} ${n(bx + uy * w)},${n(by - ux * w)}"/></g>`;
}

// Punto cardinale da un'area a un'altra, sulla mappa (y verso il basso).
function bearing(from, to) {
  const a = area(from), b = area(to);
  const ang = Math.atan2(a.ly - b.ly, b.lx - a.lx) * 180 / Math.PI;   // 0 = est, 90 = nord
  const names = ['est', 'nord-est', 'nord', 'nord-ovest', 'ovest', 'sud-ovest', 'sud', 'sud-est'];
  return names[((Math.round(ang / 45) % 8) + 8) % 8];
}

// Nasconde le etichette che si sovrappongono a una con priorità più alta.
// Il nome resta disponibile toccando l'area e nell'elenco delle mosse.
// Fiumi, rilievi e città vengono dopo e sono al massimo una trentina per vista.
const DETAIL_MAX = { city: 14, peak: 8, river: 8, range: 5 };

function declutterLabels() {
  const kept = [];
  const place = (el) => {
    const b = el.getBBox();
    if (!b.width) return true;
    if (el.dataset.x) { b.x += Number(el.dataset.x); b.y += Number(el.dataset.y); }     // il gruppo è traslato
    const clash = kept.some(k => b.x < k.x + k.width && k.x < b.x + b.width &&
                                 b.y < k.y + k.height && k.y < b.y + b.height);
    if (!clash) kept.push(b);
    return !clash;
  };
  for (const el of $('layer-labels').children) {
    el.classList.remove('hidden');
    if (!place(el)) el.classList.add('hidden');
  }
  const [x, y, w, h] = view;
  const count = { city: 0, peak: 0, river: 0, range: 0 };
  for (const el of $('layer-dlabels').children) {
    const [ex, ey] = [Number(el.dataset.x), Number(el.dataset.y)];
    const inView = ex > x + w * .03 && ex < x + w * .97 && ey > y + h * .04 && ey < y + h * .96;
    const show = inView && count[el.dataset.k] < DETAIL_MAX[el.dataset.k];
    el.classList.toggle('hidden', !show);
    if (!show) continue;
    if (place(el)) count[el.dataset.k]++;
    else el.classList.add('hidden');
  }
}

// ---------- Fiumi, rilievi e città ----------
// Un livello in più a fine partita, caricato solo quando serve.
const detailCache = {};
let detailOn = store.get('pi_detail', true);

async function renderDetail() {
  const btn = $('btn-detail');
  const possible = !!MAP.detail && game.over;
  btn.hidden = !possible;
  btn.setAttribute('aria-pressed', String(detailOn));
  btn.title = detailOn ? 'Nascondi fiumi, rilievi e città' : 'Mostra fiumi, rilievi e città';
  btn.setAttribute('aria-label', btn.title);
  if (!possible || !detailOn) { $('layer-detail').innerHTML = ''; $('layer-dlabels').innerHTML = ''; return; }
  const key = mapKey, shown = game;
  if (!detailCache[key]) {
    try { detailCache[key] = await fetchJson(`data/detail/${key}.json`); }
    catch { return; }            // senza rete la mappa resta quella semplice
    if (game !== shown) return;
  }
  const d = detailCache[key];
  $('layer-detail').innerHTML = d.rivers.map(r => `<path class="river" d="${r.d}"/>`).join('') + `<path class="lake" d="${d.lakes}"/>`;
  const label = (k, o, text) => `<g class="dl ${k}" data-k="${k}" data-x="${o.at[0]}" data-y="${o.at[1]}" transform="translate(${o.at.join(' ')})">${text}</g>`;
  // interi e alternati, così nessun tipo occupa tutto lo spazio
  const lists = [
    d.peaks.map(o => label('peak', o, `<text class="tri">▲</text><text dy="1.05em">${esc(o.n)} ${o.h} m</text>`)),
    d.cities.map(o => label('city', o, `<circle r=".22em"/><text dy="-.75em">${esc(o.n)}</text>`)),
    d.ranges.map(o => label('range', o, `<text>${esc(o.n)}</text>`)),
    d.rivers.map(o => label('river', o, `<text>${esc(o.n)}</text>`)),
  ];
  const mixed = [];
  for (let i = 0; i < Math.max(...lists.map(l => l.length)); i++) for (const l of lists) if (l[i]) mixed.push(l[i]);
  $('layer-dlabels').innerHTML = mixed.join('');
  updateLabelSize();
}

function toggleDetail() {
  detailOn = !detailOn;
  store.set('pi_detail', detailOn);
  renderDetail();
}

// ---------- Reticolo e scala ----------
// Meridiani e paralleli veri, calcolati con la proiezione della mappa.
const RAD = Math.PI / 180;
const EE = [1.340264, -0.081106, 0.000893, 0.003796];     // coefficienti di Equal Earth

function project(lon, lat) {
  const { type, lat0, scale } = DATA.projection;
  if (type === 'rect') return [lon * Math.cos(lat0 * RAD) * scale, -lat * scale];
  const t = Math.asin(Math.sqrt(3) / 2 * Math.sin(lat * RAD)), t2 = t * t, t6 = t2 ** 3;
  const x = lon * RAD * Math.cos(t) / (Math.sqrt(3) / 2 * (EE[0] + 3 * EE[1] * t2 + t6 * (7 * EE[2] + 9 * EE[3] * t2)));
  return [x * scale, -t * (EE[0] + EE[1] * t2 + t6 * (EE[2] + EE[3] * t2)) * scale];
}

function latAt(y) {
  const { type, scale } = DATA.projection;
  if (type === 'rect') return -y / scale;
  let lo = -90, hi = 90;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (project(0, mid)[1] > y) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
const lonAt = (x, lat) => x / project(1, lat)[0];

const GRID_STEPS = [30, 15, 10, 5, 2, 1, .5, .2, .1, .05];
const degrees = (v, pos, neg) => {
  const a = Math.abs(v);
  return (a % 1 ? a.toFixed(a * 10 % 1 > .01 && a * 10 % 1 < .99 ? 2 : 1).replace('.', ',') : a) + '°' + (v > 0 ? pos : v < 0 ? neg : '');
};

function renderGrid(upp) {
  const [x, y, w, h] = view;
  const world = DATA.projection.type !== 'rect';
  const south = Math.max(-90, latAt(y + h)), north = Math.min(90, latAt(y)), mid = (south + north) / 2;
  const limit = (v) => world ? Math.min(180, Math.max(-180, v)) : v;
  const lons = [south, mid, north].flatMap(l => [limit(lonAt(x, l)), limit(lonAt(x + w, l))]);
  const west = Math.min(...lons), east = Math.max(...lons);
  const span = Math.max(limit(lonAt(x + w, mid)) - limit(lonAt(x, mid)), north - south);
  const step = GRID_STEPS.find(s => span / s >= 4) || GRID_STEPS[GRID_STEPS.length - 1];
  const n = (v) => v.toFixed(1);
  const grid = (from, to) => {
    const out = [];
    for (let i = Math.ceil(from / step - 1e-9); i * step <= to + 1e-9; i++) out.push(+(i * step).toFixed(3));
    return out;
  };
  let d = '', labels = '';
  for (const lat of grid(south, north)) {
    const [x0, py] = project(west, lat), [x1] = project(east, lat);
    d += `M${n(x0)},${n(py)}H${n(x1)}`;
    if (py > y + 14 * upp && py < y + h - 26 * upp) labels += `<text class="deg" x="${n(x + 4 * upp)}" y="${n(py - 3 * upp)}">${degrees(lat, 'N', 'S')}</text>`;
  }
  const spacing = (project(step, mid)[0] - project(0, mid)[0]) / upp;
  const bottom = y + h - 6 * upp <= project(0, -85)[1] && spacing > 38;      // niente gradi sotto il polo o ammassati
  for (const lon of grid(west, east)) {
    const lats = world ? Array.from({ length: 19 }, (_, i) => south + (north - south) * i / 18) : [south, north];
    d += 'M' + lats.map(l => project(lon, l).map(n).join(',')).join('L');
    const px = project(lon, latAt(y + h - 6 * upp))[0];
    if (bottom && px > x + 24 * upp && px < x + w - 24 * upp) labels += `<text class="deg" x="${n(px + 3 * upp)}" y="${n(y + h - 5 * upp)}">${degrees(lon, 'E', 'O')}</text>`;
  }
  $('layer-grid').innerHTML = `<path class="grat" d="${d}"/>`;
  $('layer-deg').innerHTML = labels;
  $('layer-deg').setAttribute('font-size', (9.5 * upp).toFixed(3));
}

// Scala grafica: solo sulle mappe locali, dove vale su tutta la carta.
function renderScale(upp) {
  const box = $('scale');
  box.hidden = DATA.projection.type !== 'rect';
  if (box.hidden) return;
  const kmPerPx = upp * 111.32 / DATA.projection.scale;
  const max = 90 * kmPerPx;
  const pow = 10 ** Math.floor(Math.log10(max));
  const km = [5, 2, 1].map(k => k * pow).find(k => k <= max);
  box.style.width = (km / kmPerPx).toFixed(0) + 'px';
  box.textContent = km >= 1 ? `${km} km` : `${Math.round(km * 1000)} m`;
}

function bboxOf(sigs) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of sigs) {
    const b = area(s).bbox;
    x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]);
    x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]);
  }
  return [x0, y0, x1 - x0, y1 - y0];
}

// Altezza della mappa: sul telefono lascia spazio a stato e campo di testo, sugli
// schermi larghi arriva in fondo alla finestra. Con la tastiera aperta non cambia.
function fitMapHeight() {
  const wrap = $('map-wrap');
  const top = wrap.getBoundingClientRect().top + window.scrollY;
  const wide = matchMedia('(min-width: 1000px)').matches;
  if (wide && window.scrollY > 0) return;           // la mappa è agganciata: la misura non vale
  const below = wide ? 24 : $('status').offsetHeight + $('progress').offsetHeight + $('dock').offsetHeight + 24;
  const room = document.documentElement.clientHeight - top - below;
  wrap.style.height = Math.round(wide ? Math.min(900, Math.max(460, room)) : Math.min(560, Math.max(230, room))) + 'px';
}

// Gli aiuti compaiono sulla mappa: sul telefono i loro pulsanti sono più in
// basso, quindi si torna su.
function showMap() {
  if (matchMedia('(max-width: 999px)').matches) window.scrollTo(0, 0);
}

// Adatta un riquadro alle proporzioni del contenitore.
function fitToWrap(box) {
  const wrap = $('map-wrap');
  const ratio = (wrap.clientWidth / wrap.clientHeight) || 1;
  let [x, y, w, h] = box;
  if (w / h < ratio) { const nw = h * ratio; x -= (nw - w) / 2; w = nw; }
  else { const nh = w / ratio; y -= (nh - h) / 2; h = nh; }
  return [x, y, w, h];
}

function targetView() {
  const full = DATA.viewBox;
  if (showAll) return fitToWrap(full);
  let [x, y, w, h] = bboxOf(revealedList());
  const pad = Math.max(w, h) * 0.2 + 20;
  x -= pad; y -= pad; w += 2 * pad; h += 2 * pad;
  const min = 160;
  if (w < min) { x -= (min - w) / 2; w = min; }
  if (h < min) { y -= (min - h) / 2; h = min; }
  if (w >= full[2] && h >= full[3]) return fitToWrap(full);
  return fitToWrap([x, y, w, h]);
}

// quick: durante un gesto si salta il ricalcolo delle etichette sovrapposte,
// che sulle mappe grandi è lento; si rifà alla fine del gesto.
function setView(v, quick = false) {
  view = v;
  $('map').setAttribute('viewBox', v.map(n => n.toFixed(1)).join(' '));
  updateLabelSize(quick);
}

const PIN_BELOW = 26;           // sotto questi pixel un'area ha bisogno del segnaposto

function updateLabelSize(quick = false) {
  if (!view) return;
  const px = $('map-wrap').clientWidth || 500;
  const unitsPerPx = view[2] / px;
  $('layer-labels').setAttribute('font-size', (13 * unitsPerPx).toFixed(2));
  $('layer-dlabels').setAttribute('font-size', (10.5 * unitsPerPx).toFixed(2));
  $('layer-sea').setAttribute('font-size', (13 * unitsPerPx).toFixed(2));
  for (const g of $('layer-sea').children) {
    // da lontano il simbolo coprirebbe più del tratto che indica
    const a = area(g.dataset.a), b = area(g.dataset.b);
    g.classList.toggle('far', Math.hypot(a.lx - b.lx, a.ly - b.ly) / unitsPerPx < 26);
  }
  const pinned = new Set();
  for (const pin of $('layer-pins').children) {
    const b = area(pin.dataset.s).bbox;
    const small = Math.max(b[2] - b[0], b[3] - b[1]) / unitsPerPx < PIN_BELOW;
    pin.classList.toggle('hidden', !small);
    if (small) pinned.add(pin.dataset.s);
    for (const el of pin.children) el.setAttribute('transform', `scale(${unitsPerPx.toFixed(4)})`);
  }
  for (const el of $('layer-labels').children) {
    if (pinned.has(el.dataset.s)) el.setAttribute('dy', '.85em'); else el.removeAttribute('dy');
  }
  renderGrid(unitsPerPx);
  renderScale(unitsPerPx);
  if (!quick) declutterLabels();
}

// ---------- Zoom e spostamento a mano ----------
// Pizzico e trascinamento sul telefono, rotella e trascinamento col mouse,
// pulsanti + e −. Una nuova mossa riporta la vista sulla partita.
function clientToMap(cx, cy) {
  const r = $('map').getBoundingClientRect();
  return [view[0] + (cx - r.left) / r.width * view[2], view[1] + (cy - r.top) / r.height * view[3]];
}

function clampView([x, y, w, h]) {
  const full = fitToWrap(DATA.viewBox);
  const k = Math.min(Math.max(w, full[2] / 80), full[2] * 1.5) / w;   // da 80x a 1/1,5 della mappa intera
  const nw = w * k, nh = h * k;
  const cx = x + w / 2, cy = y + h / 2;
  // il centro della vista resta dentro la mappa
  const mx = Math.min(Math.max(cx, full[0]), full[0] + full[2]);
  const my = Math.min(Math.max(cy, full[1]), full[1] + full[3]);
  return [mx - nw / 2, my - nh / 2, nw, nh];
}

function zoomAt(factor, cx, cy, quick = false) {
  if (!view) return;
  cancelAnimationFrame(updateZoom.raf);
  const [px, py] = clientToMap(cx, cy);
  const [x, y, w, h] = view;
  const nw = w / factor, nh = h / factor;
  // il punto sotto il dito o il cursore resta fermo
  setView(clampView([px - (px - x) * nw / w, py - (py - y) * nh / h, nw, nh]), quick);
}

function zoomButton(factor) {
  const r = $('map').getBoundingClientRect();
  zoomAt(factor, r.left + r.width / 2, r.top + r.height / 2);
}

function initMapGestures() {
  const svg = $('map');
  const pointers = new Map();         // pointerId -> [x, y]
  let last = null;                    // {x, y, dist} della posizione precedente del gesto
  let moved = false;

  const snapshot = () => {
    const pts = [...pointers.values()];
    const x = pts.reduce((a, p) => a + p[0], 0) / pts.length;
    const y = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const dist = pts.length > 1 ? Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) : 0;
    return { x, y, dist };
  };

  svg.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    last = snapshot();
    if (pointers.size === 1) moved = false;
  });
  svg.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !view) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    const now = snapshot();
    if (!moved && Math.hypot(now.x - last.x, now.y - last.y) < 6 && pointers.size === 1) return;
    if (!moved) svg.setPointerCapture(e.pointerId);
    moved = true;
    hideTooltip();
    cancelAnimationFrame(updateZoom.raf);
    const r = svg.getBoundingClientRect();
    const [x, y, w, h] = view;
    let next = [x - (now.x - last.x) / r.width * w, y - (now.y - last.y) / r.height * h, w, h];
    setView(clampView(next), true);
    if (now.dist && last.dist) zoomAt(now.dist / last.dist, now.x, now.y, true);
    last = now;
  });
  const end = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    last = pointers.size ? snapshot() : null;
    if (!pointers.size && moved) declutterLabels();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  // Un trascinamento non vale come tocco su un'area.
  svg.addEventListener('click', (e) => {
    if (moved) { e.stopImmediatePropagation(); moved = false; }
  }, true);

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomAt(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), e.clientX, e.clientY, true);
    clearTimeout(initMapGestures.wheelTimer);
    initMapGestures.wheelTimer = setTimeout(declutterLabels, 150);
  }, { passive: false });

  $('btn-zoom-in').addEventListener('click', () => zoomButton(1.6));
  $('btn-zoom-out').addEventListener('click', () => zoomButton(1 / 1.6));
}

function updateZoom(animate = true) {
  const to = targetView();
  const from = view;
  if (!animate || !from || REDUCED_MOTION) { setView(to); return; }
  const t0 = performance.now();
  const dur = 550;
  cancelAnimationFrame(updateZoom.raf);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    const k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    setView(from.map((f, i) => f + (to[i] - f) * k));
    if (t < 1) updateZoom.raf = requestAnimationFrame(step);
  };
  updateZoom.raf = requestAnimationFrame(step);
}

function renderZoomButton() {
  const btn = $('btn-zoom');
  btn.innerHTML = ic(showAll ? 'target' : 'fit');
  btn.title = showAll ? 'Torna alla partita' : MAP.zoomTitle;
  btn.setAttribute('aria-label', btn.title);
}

function toggleShowAll() {
  showAll = !showAll;
  renderZoomButton();
  updateZoom();
}
