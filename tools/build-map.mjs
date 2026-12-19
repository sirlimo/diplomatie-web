// Génère la géométrie low poly des 75 territoires à partir du trait de côte Natural Earth (domaine public).
// Usage : npx tsx tools/build-map.mjs <ne_50m_land.geojson> <sortie.json> [debug-grid.json]
// Chaque territoire est défini par des « graines » (lon, lat) ; les cellules terrestres (ou maritimes)
// sont attribuées à la graine la plus proche *en restant sur terre* (ou en mer), ce qui respecte les côtes.
import fs from 'node:fs';
import { ARMY_ADJ, FLEET_ADJ, provOf } from '../shared/src/map.ts';
import { contours } from 'd3-contour';

const [, , landPath, outPath, debugPath] = process.argv;
const RES = 0.2; // degrés par cellule
const LON0 = -25, LON1 = 50, LAT0 = 28, LAT1 = 73;
const W = Math.round((LON1 - LON0) / RES), H = Math.round((LAT1 - LAT0) / RES);
const KX = Math.cos((50 * Math.PI) / 180);
const proj = (lon, lat) => [+((lon - 12) * KX).toFixed(3), +(lat - 50).toFixed(3)];

// Graines : première = position de l'unité / du nom
const LAND = {
  cly: [[-4.6, 56.9], [-5.3, 58.0], [-4.2, 55.6]],
  edi: [[-2.9, 56.4], [-2.6, 57.4], [-2.3, 55.6], [-3.4, 58.4]],
  lvp: [[-2.8, 53.8], [-3.0, 54.7], [-5.0, 55.0]],
  yor: [[-1.3, 54.0], [-0.6, 53.4]],
  wal: [[-3.7, 52.3], [-4.5, 51.8], [-2.5, 53.0]],
  lon: [[-0.3, 51.6], [0.9, 52.4], [-1.5, 51.1]],
  bre: [[-3.2, 48.2], [-1.2, 48.0]],
  pic: [[2.0, 50.0], [1.0, 49.6]],
  par: [[2.2, 48.3], [1.0, 47.2]],
  bur: [[4.8, 47.2], [5.6, 48.8], [3.5, 46.0], [4.3, 49.4]],
  gas: [[-0.3, 44.4], [1.5, 45.6], [0.5, 43.3]],
  mar: [[5.2, 43.9], [3.2, 43.6], [6.3, 45.0], [2.7, 42.7]],
  bel: [[4.6, 50.6]],
  hol: [[5.6, 52.3]],
  ruh: [[7.3, 50.9], [8.2, 49.6]],
  kie: [[9.6, 53.6], [8.0, 53.0], [9.5, 54.6]],
  ber: [[13.2, 52.8], [12.0, 53.8]],
  mun: [[11.2, 48.6], [9.4, 49.8], [8.6, 48.2], [12.8, 50.8], [13.8, 51.1]],
  sil: [[16.6, 51.0]],
  pru: [[20.5, 54.1], [17.5, 54.0]],
  den: [[9.3, 56.1], [11.9, 55.5], [10.3, 55.3]],
  swe: [[15.2, 59.8], [14.3, 56.8], [17.7, 63.5], [20.0, 66.8], [18.5, 57.5]],
  nwy: [[9.0, 61.0], [13.5, 65.8], [21.0, 69.6], [6.5, 59.0], [26.5, 70.3], [11.2, 63.8], [14.2, 67.2], [16.0, 68.5], [18.5, 69.4], [23.5, 70.2], [12.6, 64.9]],
  fin: [[26.0, 62.6], [26.0, 66.8], [23.0, 61.0]],
  stp: [[31.0, 60.8], [35.0, 64.5], [41.0, 66.0], [46.0, 63.5], [34.0, 68.0]],
  mos: [[37.6, 55.6], [45.0, 57.5], [44.5, 52.5], [33.0, 54.5], [28.5, 53.9], [25.0, 52.8]],
  lvn: [[25.0, 57.0], [27.5, 55.2], [23.0, 56.5], [24.5, 54.6], [23.6, 54.2]],
  war: [[20.8, 52.1], [23.8, 52.6]],
  ukr: [[29.5, 49.8], [34.5, 49.5], [26.0, 50.5], [24.6, 51.2]],
  sev: [[34.3, 45.2], [36.5, 47.3], [42.0, 47.0], [45.5, 44.8], [40.0, 45.5], [30.4, 45.9]],
  gal: [[23.6, 49.4], [25.5, 48.5], [19.9, 50.0], [19.0, 49.8]],
  boh: [[14.5, 49.8], [16.5, 49.4], [17.6, 49.6]],
  vie: [[16.0, 47.7], [14.2, 47.3], [17.8, 48.4]],
  bud: [[19.8, 47.1], [22.5, 46.7], [21.5, 48.3]],
  tyr: [[11.5, 46.8], [13.2, 47.6]],
  tri: [[14.3, 45.5], [17.2, 44.2], [16.0, 43.4]],
  ven: [[10.6, 45.4], [11.8, 45.5], [12.4, 44.6], [13.2, 43.7], [11.0, 44.9], [13.9, 42.9], [14.1, 42.55]],
  pie: [[7.4, 45.0], [7.8, 44.4], [8.4, 45.4], [9.0, 45.9], [9.6, 46.3], [10.2, 46.4], [9.2, 45.3], [8.7, 44.4], [9.45, 44.6]],
  tus: [[10.8, 43.5], [11.3, 43.0], [10.2, 44.1], [10.5, 43.2], [9.9, 44.2]],
  rom: [[12.5, 42.0], [13.3, 42.3], [12.0, 42.6], [13.3, 41.6], [13.9, 41.4]],
  apu: [[15.6, 41.5], [16.8, 40.8], [17.8, 40.4], [14.6, 42.0], [14.9, 41.75], [14.5, 42.25]],
  nap: [[15.2, 40.5], [15.8, 40.2], [16.2, 39.0], [15.9, 38.3]],
  ser: [[20.6, 43.8], [21.5, 42.1]],
  alb: [[19.9, 41.2]],
  gre: [[21.9, 39.2], [22.3, 37.5], [23.5, 40.6], [22.0, 41.2]],
  bul: [[25.2, 42.6], [25.5, 41.15]],
  rum: [[25.2, 45.4], [27.8, 45.2], [23.5, 46.5]],
  con: [[27.2, 41.4], [29.5, 40.3]],
  ank: [[32.8, 40.4], [36.0, 41.0]],
  smy: [[28.3, 38.6], [32.5, 38.2], [35.8, 37.4]],
  arm: [[41.0, 40.1], [42.5, 41.5], [39.0, 39.0]],
  syr: [[37.2, 35.4], [39.5, 36.5], [36.8, 33.5]],
  spa: [[-3.7, 40.1], [-4.5, 42.5], [-0.8, 41.6], [-4.6, 37.6], [-1.5, 38.6], [2.0, 41.6]],
  por: [[-8.1, 39.8], [-8.1, 41.4], [-8.0, 37.6]],
  naf: [[-2.0, 33.0], [2.5, 35.2], [6.0, 35.0], [-6.5, 33.5], [-3.5, 30.0], [1.0, 31.0]],
  tun: [[9.6, 35.5], [9.0, 33.0]],
};
const NEUTRAL_LAND = [
  [-8.0, 53.3], [-7.0, 54.6], // Irlande
  [-19.0, 64.9], // Islande
  [8.2, 46.8], [7.3, 46.4], // Suisse
  [9.0, 40.0], [9.1, 42.1], [24.9, 35.2], [33.2, 35.1], [3.0, 39.6], // îles
  [14.0, 30.0], [20.0, 30.5], [26.0, 30.0], [30.0, 29.5], [12.0, 28.5], // Libye / Égypte
  [40.0, 32.0], [44.0, 33.5], [46.0, 37.5], [47.0, 40.0], [35.8, 31.0], // Moyen-Orient / Perse
  [48.5, 47.0], [48.0, 50.5], [49.0, 55.0], [49.0, 60.0], [49.0, 66.0], // bord est
];
const SEA = {
  nao: [[-20.0, 54.0], [-16.0, 48.0], [-22.0, 61.0], [-13.0, 58.0], [-6.6, 55.7]],
  nwg: [[2.0, 66.0], [-8.0, 66.5], [8.0, 70.0], [-2.0, 71.5], [-3.0, 59.6]],
  bar: [[38.0, 71.5], [30.0, 72.0], [38.5, 66.5]],
  nth: [[3.0, 56.0], [1.5, 58.5], [2.5, 53.5], [7.6, 56.0]],
  ska: [[9.5, 57.9]],
  hel: [[7.5, 54.3]],
  bal: [[17.5, 55.8], [19.5, 58.0], [13.5, 54.6]],
  bot: [[20.5, 62.0], [23.0, 64.5], [26.0, 59.8], [20.5, 59.8]],
  eng: [[-2.5, 50.0], [-5.0, 49.5], [1.0, 50.7]],
  iri: [[-6.5, 51.5], [-5.0, 53.8], [-9.0, 51.0]],
  mao: [[-13.0, 43.0], [-13.0, 37.0], [-16.0, 40.0], [-11.0, 33.0], [-4.5, 45.5], [-6.0, 35.9]],
  wes: [[3.0, 38.5], [-1.5, 36.6], [6.5, 38.5], [-4.5, 36.2]],
  lyo: [[5.0, 42.0], [7.5, 43.4], [3.6, 42.0]],
  tys: [[11.5, 39.5], [13.5, 41.0]],
  ion: [[18.5, 37.0], [20.0, 34.5], [15.0, 35.0], [18.5, 39.5], [24.0, 33.5]],
  adr: [[15.5, 43.0], [13.0, 44.8], [18.3, 41.6]],
  aeg: [[25.0, 38.5], [24.5, 36.2], [24.5, 40.2]],
  eas: [[30.0, 34.5], [33.5, 33.5], [28.5, 35.8]],
  bla: [[34.0, 43.3], [30.5, 44.0], [38.5, 42.5], [36.8, 45.6]],
};
// Emplacements des côtes multiples (unités)
const COASTS = {
  'spa/nc': [-5.6, 43.15], 'spa/sc': [-2.6, 37.1],
  'stp/nc': [35.5, 68.4], 'stp/sc': [29.4, 60.2],
  'bul/ec': [27.5, 42.9], 'bul/sc': [24.5, 41.3],
};

// Graines supplémentaires (réglage automatique des longueurs de frontières) : tools/map-extra-seeds.json
const EXTRA_PATH = new URL('./map-extra-seeds.json', import.meta.url);
if (fs.existsSync(EXTRA_PATH)) {
  const extra = JSON.parse(fs.readFileSync(EXTRA_PATH, 'utf8'));
  for (const [id, pts] of Object.entries(extra)) (LAND[id] ?? SEA[id]).push(...pts);
}

// --- 1. Masque terre/mer ---
const land = new Uint8Array(W * H);
const geo = JSON.parse(fs.readFileSync(landPath, 'utf8'));
const cx = (lon) => (lon - LON0) / RES, cy = (lat) => (lat - LAT0) / RES;
for (const f of geo.features) {
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys) {
    let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
    for (const [lo, la] of poly[0]) { minLat = Math.min(minLat, la); maxLat = Math.max(maxLat, la); minLon = Math.min(minLon, lo); maxLon = Math.max(maxLon, lo); }
    if (maxLat < LAT0 || minLat > LAT1 || maxLon < LON0 || minLon > LON1) continue;
    const y0 = Math.max(0, Math.floor(cy(minLat))), y1 = Math.min(H - 1, Math.ceil(cy(maxLat)));
    for (let y = y0; y <= y1; y++) {
      const lat = LAT0 + (y + 0.5) * RES;
      const xs = [];
      for (const ring of poly) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [x1, y1_] = ring[j], [x2, y2] = ring[i];
          if ((y1_ > lat) !== (y2 > lat)) xs.push(x1 + ((lat - y1_) / (y2 - y1_)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil(cx(xs[k]) - 0.5)), b = Math.min(W - 1, Math.floor(cx(xs[k + 1]) - 0.5));
        for (let x = a; x <= b; x++) land[y * W + x] = 1;
      }
    }
  }
}


// Italie un peu épaissie (demande de Thomas) : la péninsule gagne une case de terre tout autour,
// sans toucher aux Balkans, à la Sicile, à la Corse ni à la Sardaigne.
{
  const balkLon = (lat) => 19.4 - (lat - 41.8) * 1.85; // côte est de l'Adriatique, approchée
  const italian = (lon, lat) => lat > 37.8 && lat < 45.9 && lon > 6.6 && lon < 18.8
    && lon < balkLon(lat) - 0.9
    && !(lon < 15.5 && lat < 38.4) // Sicile
    && !(lon < 9.9 && lat < 43.2); // Corse, Sardaigne
  const add = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (land[y * W + x]) continue;
    const lon = LON0 + (x + 0.5) * RES, lat = LAT0 + (y + 0.5) * RES;
    if (!italian(lon, lat)) continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const j = (y + dy) * W + x + dx;
      if (land[j] && italian(LON0 + (x + dx + 0.5) * RES, LAT0 + (y + dy + 0.5) * RES)) { near = true; break; }
    }
    if (near) add.push(y * W + x);
  }
  for (const j of add) land[j] = 1;
}

// Détroit de l'Øresund : sur le plateau, le Danemark touche la Suède ; on y pose un pont de terre d'une case.
for (let lat = 55.5; lat <= 56.2; lat += 0.2) for (let lon = 12.4; lon <= 13.0; lon += 0.2) land[Math.floor(cy(lat)) * W + Math.floor(cx(lon))] = 1;

// --- 2. Attribution par propagation contrainte (Dijkstra sur la grille, 8 voisins) ---
// Terre et mer poussent ensemble ; une case ne peut être prise par un territoire que si cela ne le fait pas
// toucher un territoire qui ne lui est pas adjacent dans les règles officielles (graphe ARMY_ADJ ∪ FLEET_ADJ).
const ids = [];
const owner = new Int16Array(W * H).fill(-1);
const NEUTRAL = 0;
ids.push('_neutral');
const allSeeds = [];
for (const s of NEUTRAL_LAND) allSeeds.push([NEUTRAL, true, ...s]);
for (const [id, seeds] of Object.entries(LAND)) { const o = ids.push(id) - 1; for (const s of seeds) allSeeds.push([o, true, ...s]); }
for (const [id, seeds] of Object.entries(SEA)) { const o = ids.push(id) - 1; for (const s of seeds) allSeeds.push([o, false, ...s]); }
const idx = Object.fromEntries(ids.map((id, i) => [id, i]));
const allowed = new Set();
const pairKey = (a, b) => (a < b ? a * 1000 + b : b * 1000 + a);
for (const [a, set] of [...ARMY_ADJ, ...FLEET_ADJ]) for (const b of set) {
  const pa = idx[provOf(a)], pb = idx[provOf(b)];
  if (pa !== undefined && pb !== undefined) allowed.add(pairKey(pa, pb));
}
const mayTouch = (a, b) => a === b || a === NEUTRAL || b === NEUTRAL || a < 0 || b < 0 || allowed.has(pairKey(a, b));
// 8 voisins : même un contact par un coin est interdit entre territoires non adjacents
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function conflicts(i, o) {
  const x = i % W, y = (i / W) | 0;
  for (const [dx, dy] of N8) {
    const xx = x + dx, yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    if (!mayTouch(o, owner[yy * W + xx])) return true;
  }
  return false;
}
function grow(seeds) {
  const heap = [];
  const push = (d, i, o) => { heap.push([d, i, o]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const best = new Map(); // (cellule, territoire) -> distance
  for (const [o, isLand, lon, lat] of seeds) {
    const x = Math.round(cx(lon) - 0.5), y = Math.round(cy(lat) - 0.5);
    let hit = null;
    for (let r = 0; r < 12 && !hit; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      if (land[yy * W + xx] === (isLand ? 1 : 0) && !hit) hit = [xx, yy];
    }
    if (!hit) { console.warn('graine hors type', ids[o], lon, lat); continue; }
    push(0, hit[1] * W + hit[0], o);
  }
  const isLandOf = (o) => o === NEUTRAL || !!LAND[ids[o]];
  while (heap.length) {
    const [d, i, o] = pop();
    if (owner[i] !== -1) continue;
    if (conflicts(i, o)) continue; // ce territoire ne peut pas s'étendre ici
    owner[i] = o;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = yy * W + xx;
      if (owner[j] !== -1 || land[j] !== (isLandOf(o) ? 1 : 0)) continue;
      const nd = d + Math.hypot(dx * KX, dy);
      const k = j * 128 + o;
      if (nd < (best.get(k) ?? Infinity)) { best.set(k, nd); push(nd, j, o); }
    }
  }
}
grow(allSeeds);


// --- 3. Nettoyage : îlots minuscules et petites enclaves rattachés au voisin majoritaire ---
const lab = Int16Array.from(owner);
const MIN_CELLS = 8;
function components(fn) {
  const seen = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (seen[i]) continue;
    const l = lab[i];
    const comp = [i]; seen[i] = 1;
    for (let k = 0; k < comp.length; k++) {
      const c = comp[k], x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (!seen[j] && lab[j] === l) { seen[j] = 1; comp.push(j); }
      }
    }
    fn(l, comp);
  }
}
for (let pass = 0; pass < 4; pass++) {
  let changed = 0;
  components((l, comp) => {
    const small = l === -1 ? comp.length < 600 : comp.length < MIN_CELLS;
    if (!small) return;
    const votes = new Map();
    for (const c of comp) {
      const x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of N8) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const n = lab[yy * W + xx];
        if (n !== l && n !== -1) votes.set(n, (votes.get(n) ?? 0) + 1);
      }
    }
    if (!votes.size) return;
    // on ne choisit qu'un voisin compatible avec tous les voisins du morceau (pas de contact interdit)
    const around = new Set(votes.keys());
    const ok = [...votes.entries()].filter(([v]) => [...around].every((n) => mayTouch(v, n)));
    let best = ok.sort((p, q) => q[1] - p[1] || p[0] - q[0])[0]?.[0];
    if (best === undefined) { if (!land[comp[0]]) return; best = NEUTRAL; }
    for (const c of comp) lab[c] = best;
    changed++;
  });
  if (!changed) break;
}

// --- 4. Contours partagés : les frontières sont des arcs communs, simplifiés une seule fois ---
// Les sommets sont les coins de la grille (gx ∈ [0, W], gy ∈ [0, H]) ; une cellule (x, y) couvre [x, x+1] × [y, y+1].
const L = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -2 : lab[y * W + x]);
const vkey = (gx, gy) => gy * (W + 1) + gx;
const vxy = (k) => [k % (W + 1), Math.floor(k / (W + 1))];
/** Sommet « fixe » : au moins 3 territoires s'y touchent, ou 2 en damier. */
function isJunction(k) {
  const [gx, gy] = vxy(k);
  const a = L(gx - 1, gy - 1), b = L(gx, gy - 1), c = L(gx - 1, gy), d = L(gx, gy);
  const n = new Set([a, b, c, d]).size;
  return n >= 3 || (n === 2 && a === d && b === c && a !== b);
}
function ringsOf(o) {
  // arêtes orientées, territoire à gauche (sens trigonométrique, lat vers le haut)
  const out = new Map();
  const add = (k1, k2) => { if (!out.has(k1)) out.set(k1, []); out.get(k1).push(k2); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (lab[y * W + x] !== o) continue;
    if (L(x, y - 1) !== o) add(vkey(x, y), vkey(x + 1, y));
    if (L(x + 1, y) !== o) add(vkey(x + 1, y), vkey(x + 1, y + 1));
    if (L(x, y + 1) !== o) add(vkey(x + 1, y + 1), vkey(x, y + 1));
    if (L(x - 1, y) !== o) add(vkey(x, y + 1), vkey(x, y));
  }
  const rings = [];
  for (const start of out.keys()) {
    while (out.get(start)?.length) {
      const ring = [start];
      let prev = start, cur = out.get(start).pop();
      while (cur !== start) {
        ring.push(cur);
        const nexts = out.get(cur);
        let pick = 0;
        if (nexts.length > 1) {
          // pincement en damier : on tourne à droite pour garder des anneaux simples
          const [px, py] = vxy(prev), [cx_, cy_] = vxy(cur);
          const dx = cx_ - px, dy = cy_ - py;
          pick = nexts.findIndex((n) => { const [nx, ny] = vxy(n); return (nx - cx_) === dy && (ny - cy_) === -dx; });
          if (pick < 0) pick = 0;
        }
        prev = cur;
        cur = nexts.splice(pick, 1)[0];
      }
      rings.push(ring);
    }
  }
  return rings;
}
function dp(pts, tol) {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    const len = Math.hypot(bx - ax, by - ay);
    let best = -1, bd = 0;
    for (let k = i + 1; k < j; k++) {
      // boucle (extrémités confondues) : distance au point de départ
      const d = len < 1e-9 ? Math.hypot(pts[k][0] - ax, pts[k][1] - ay)
        : Math.abs((bx - ax) * (ay - pts[k][1]) - (ax - pts[k][0]) * (by - ay)) / len;
      if (d > bd + 1e-12) { bd = d; best = k; }
    }
    if (best > 0 && bd > tol) { keep[best] = 1; stack.push([i, best], [best, j]); }
  }
  return pts.filter((_, k) => keep[k]);
}
const TOL = 0.75; // en cellules
/** Garde les extrémités et `m` points intermédiaires régulièrement espacés (déterministe). */
function forceMid(pts, m) {
  const out = [pts[0]];
  for (let i = 1; i <= m; i++) out.push(pts[Math.round((i * (pts.length - 1)) / (m + 1))]);
  out.push(pts[pts.length - 1]);
  return out;
}
const arcCache = new Map();
function simplifyArc(keys) {
  const n = keys.length;
  const fwd = keys[0] !== keys[n - 1] ? keys[0] < keys[n - 1] : keys[1] < keys[n - 2];
  const canon = fwd ? keys : [...keys].reverse();
  const id = canon.join(',');
  let res = arcCache.get(id);
  if (!res) {
    // ici x est compressé par cos(lat) pour simplifier dans l'espace affiché
    const pts = canon.map((k) => { const [gx, gy] = vxy(k); return [gx * KX, gy, k]; });
    let kept = dp(pts, TOL);
    // jamais d'arc réduit à un segment : on garde au moins un point intermédiaire (deux pour une boucle)
    if (kept.length < 3 && pts.length > 2) kept = dp(pts, 0).length > 2 ? forceMid(pts, canon[0] === canon[n - 1] ? 2 : 1) : kept;
    res = kept.map((p) => p[2]);
    arcCache.set(id, res);
  }
  return fwd ? res : [...res].reverse();
}
const ringArea = (r) => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
function inside(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const toXY = (k) => { const [gx, gy] = vxy(k); return proj(LON0 + gx * RES, LAT0 + gy * RES); };
function regionPolys(o) {
  // classement sur les anneaux bruts (coordonnées de grille, exactes), simplification ensuite
  const raw = ringsOf(o).map((ring) => ({ ring, pts: ring.map(vxy) }));
  const outers = raw.filter((r) => ringArea(r.pts) > 0).map((r) => ({ ...r, holes: [] }));
  for (const h of raw.filter((r) => ringArea(r.pts) < 0)) {
    // un point juste à gauche (côté territoire) du milieu de la première arête du trou
    const [ax, ay] = h.pts[0], [bx, by] = h.pts[1];
    const pt = [(ax + bx) / 2 - (by - ay) * 0.25, (ay + by) / 2 + (bx - ax) * 0.25];
    const host = outers.filter((r) => inside(pt, r.pts)).sort((p, q) => ringArea(p.pts) - ringArea(q.pts))[0];
    if (host) host.holes.push(h);
  }
  const simplifyRing = (ring) => {
    let fixed = ring.map((k, i) => (isJunction(k) ? i : -1)).filter((i) => i >= 0);
    // anneau sans jonction (île entourée d'un seul voisin) : même point de départ vu des deux côtés
    if (!fixed.length) fixed = [ring.reduce((bi, k, i) => (k < ring[bi] ? i : bi), 0)];
    const out = [];
    for (let f = 0; f < fixed.length; f++) {
      const i = fixed[f], j = fixed[(f + 1) % fixed.length];
      const seg = [];
      for (let k = i; ; k = (k + 1) % ring.length) { seg.push(ring[k]); if (k === j && seg.length > 1) break; }
      out.push(...simplifyArc(seg).slice(0, -1));
    }
    return out.map(toXY);
  };
  return outers.map((r) => [simplifyRing(r.ring), ...r.holes.map((h) => simplifyRing(h.ring))].filter((x) => x.length >= 3)).filter((p) => p.length && p[0].length >= 3);
}

if (debugPath) fs.writeFileSync(debugPath, JSON.stringify({ W, H, ids, owner: Array.from(lab), land: Array.from(land) }));

const provinces = {};
for (let o = 1; o < ids.length; o++) {
  const id = ids[o];
  const seeds = LAND[id] ?? SEA[id];
  provinces[id] = { polys: regionPolys(o), center: proj(...seeds[0]) };
}
const coasts = Object.fromEntries(Object.entries(COASTS).map(([k, v]) => [k, proj(...v)]));
const out = {
  bounds: { min: proj(LON0, LAT0), max: proj(LON1, LAT1) },
  provinces,
  coasts,
  neutral: regionPolys(NEUTRAL),
};
fs.writeFileSync(outPath, JSON.stringify(out));
console.log('écrit', outPath, (fs.statSync(outPath).size / 1024).toFixed(0), 'Ko');
