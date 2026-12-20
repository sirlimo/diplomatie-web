// Géométrie de la carte (coordonnées monde : x vers l'est, z vers le sud) et outils de position.
import mapData from './data/map.json';
import reliefData from './data/relief.json';
import { FLEET_ADJ, PROV, PROVINCES, provOf, type Power } from './map';
import type { GameState } from './types';

export type Ring = [number, number][];
interface MapJson {
  bounds: { min: [number, number]; max: [number, number] };
  provinces: Record<string, { polys: Ring[][]; center: [number, number] }>;
  coasts: Record<string, [number, number]>;
  neutral: Ring[][];
}
export const MAP = mapData as unknown as MapJson;

/** Hauteur de la terre au bord de l'eau (le relief s'ajoute par-dessus). */
export const LAND_H = 0.05;
/** Niveau de la mer. */
export const SEA_H = 0.02;

// --- Relief réel (altitudes Terrarium, réduites en grille de 0,15) ---
const RELIEF = reliefData as { x0: number; y0: number; step: number; nx: number; ny: number; data: string };
const RELIEF_Q: Uint8Array = (() => {
  const bin = atob(RELIEF.data);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
})();
/** Échelle verticale du relief : discrète dans la vue Ordres, plus marquée en vue Diplomate. */
export const RELIEF_ORDERS = 0.25;
export const RELIEF_DIPLO = 0.7;
let reliefK = RELIEF_ORDERS;
export const setReliefScale = (k: number) => { reliefK = k; };
export const reliefScale = () => reliefK;

/** Relief normalisé (0 = niveau de la mer, ~0,7 = hautes Alpes), lissé et continu. */
export function reliefAt(x: number, z: number): number {
  const gx = Math.min(RELIEF.nx - 1.001, Math.max(0, (x - RELIEF.x0) / RELIEF.step));
  const gy = Math.min(RELIEF.ny - 1.001, Math.max(0, (-z - RELIEF.y0) / RELIEF.step));
  const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
  const q = (i: number, j: number) => RELIEF_Q[j * RELIEF.nx + i];
  const v = (q(ix, iy) * (1 - fx) * (1 - fy) + q(ix + 1, iy) * fx * (1 - fy) + q(ix, iy + 1) * (1 - fx) * fy + q(ix + 1, iy + 1) * fx * fy) / 255;
  return v * Math.sqrt(v); // v = racine de l'altitude : on garde ~altitude^0,75
}
/** Hauteur d'un point de terre. */
export const terrainH = (x: number, z: number) => LAND_H + reliefK * reliefAt(x, z);

/** Hauteur au centre d'un territoire (mer : niveau de la mer). */
export const heightOf = (prov: string) => {
  if (PROV[prov]?.type === 'sea') return SEA_H;
  const c = MAP.provinces[prov]?.center ?? [0, 0];
  return terrainH(c[0], -c[1]);
};

/** Position monde [x, y, z] d'un emplacement (centre du territoire ou côte précise). */
export function posOf(loc: string): [number, number, number] {
  const c = MAP.coasts[loc] ?? MAP.provinces[provOf(loc)]?.center ?? [0, 0];
  return [c[0], surfaceAt(c[0], -c[1]), -c[1]];
}

const KX = Math.cos((50 * Math.PI) / 180);
/** Longitude/latitude -> position monde (x, z). */
export const geoXZ = (lon: number, lat: number): [number, number] => [(lon - 12) * KX, -(lat - 50)];

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

type BBox = [number, number, number, number];
const ringBox = (r: Ring): BBox => {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [a, b, c, d];
};
const INDEX: { id: string; box: BBox; poly: Ring[] }[] = PROVINCES.flatMap((p) => MAP.provinces[p.id].polys.map((poly) => ({ id: p.id, box: ringBox(poly[0]), poly })));
const NEUTRAL_INDEX = MAP.neutral.map((poly) => ({ box: ringBox(poly[0]), poly }));
const inBox = (b: BBox, x: number, y: number) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

/** Territoire sous un point monde (x, z), ou null (terre neutre / hors carte). */
export function provinceAt(x: number, z: number): string | null {
  const y = -z;
  for (const e of INDEX) {
    if (inBox(e.box, x, y) && inRing(x, y, e.poly[0]) && !e.poly.slice(1).some((h) => inRing(x, y, h))) return e.id;
  }
  return null;
}

/** Le point est-il sur une terre neutre (Suisse, Irlande, Afrique…) ? */
export function isNeutralLand(x: number, z: number): boolean {
  const y = -z;
  return NEUTRAL_INDEX.some((e) => inBox(e.box, x, y) && inRing(x, y, e.poly[0]));
}

/** Hauteur du sol, robuste aux petits interstices entre territoires. */
export function surfaceAt(x: number, z: number): number {
  const p = provinceAt(x, z);
  if (p) return PROV[p].type === 'sea' ? SEA_H : terrainH(x, z);
  if (isNeutralLand(x, z)) return terrainH(x, z);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const q = provinceAt(x + Math.cos(a) * 0.25, z + Math.sin(a) * 0.25);
    if (q && PROV[q].type !== 'sea') return terrainH(x, z);
  }
  return SEA_H;
}

const fleetCache = new Map<string, [number, number]>();
/** Position d'une flotte : toujours dans sa propre case. En mer, au centre ; sur une côte,
 *  au bord de l'eau du côté de la mer voisine (quitte à être un peu sur la terre). */
export function fleetPos(loc: string): [number, number, number] {
  const prov = provOf(loc);
  if (PROV[prov]?.type === 'sea') return posOf(loc);
  const hit = fleetCache.get(loc);
  if (hit) return [hit[0], surfaceAt(hit[0], hit[1]), hit[1]];
  let [sx, , sz] = posOf(loc);
  // côte multiple (ex. Espagne côte nord) : le point de départ peut être en mer, on le ramène dans la case
  if (provinceAt(sx, sz) !== prov) {
    found: for (let r = 0.1; r < 3; r += 0.1) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      if (provinceAt(sx + Math.cos(a) * r, sz + Math.sin(a) * r) === prov) { sx += Math.cos(a) * r; sz += Math.sin(a) * r; break found; }
    }
  }
  const seas = new Set([...(FLEET_ADJ.get(loc) ?? [])].map(provOf).filter((p) => PROV[p]?.type === 'sea'));
  let best: [number, number, number] = [sx, LAND_H, sz];
  search: for (let r = 0.15; r < 5; r += 0.1) {
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const q = provinceAt(sx + Math.cos(a) * r, sz + Math.sin(a) * r);
      if (q && seas.has(q)) {
        // on recule vers l'intérieur jusqu'à être bien dans sa case
        for (let back = 0.3; back <= r; back += 0.05) {
          const x = sx + Math.cos(a) * (r - back), z = sz + Math.sin(a) * (r - back);
          if (provinceAt(x, z) === prov && provinceAt(sx + Math.cos(a) * (r - back + 0.12), sz + Math.sin(a) * (r - back + 0.12)) === prov) {
            best = [x, LAND_H, z];
            break search;
          }
        }
        best = [sx, LAND_H, sz];
        break search;
      }
    }
  }
  fleetCache.set(loc, [best[0], best[2]]);
  return [best[0], surfaceAt(best[0], best[2]), best[2]];
}

/** Capitale de chaque puissance (emplacement du palais des congrès). */
export const CAPITAL: Record<Power, string> = { AUS: 'vie', ENG: 'lon', FRA: 'par', GER: 'ber', ITA: 'rom', RUS: 'mos', TUR: 'con' };
export const PALACE_XZ: Record<Power, [number, number]> = {
  // coordonnées monde, dans la case de la capitale, à ~1 case du pion pour ne pas le chevaucher
  AUS: [3.12, 2.95], ENG: [-8.71, -1.25], FRA: [-6.95, 2.25], GER: [1.62, -2.8],
  ITA: [0.11, 7.25], RUS: [16.86, -4.85], TUR: [9.77, 9.45],
};

/** Puissance à qui « appartient » un territoire pour les espaces fermables :
 *  le propriétaire du centre, sinon la puissance dont une armée/flotte occupe la terre. */
export function zoneOwner(state: GameState, prov: string): Power | null {
  if (PROV[prov]?.sc && state.centers[prov]) return state.centers[prov];
  if (PROV[prov]?.type === 'sea') return null;
  return state.units.find((u) => provOf(u.loc) === prov)?.power ?? null;
}

/** Territoires qui forment l'« espace » d'une puissance. */
export function zoneOf(state: GameState, power: Power): Set<string> {
  return new Set(PROVINCES.map((p) => p.id).filter((id) => zoneOwner(state, id) === power));
}

/** Hauteur du sol sous un point monde. */
export const groundAt = surfaceAt;
