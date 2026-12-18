// Géométrie de la carte (coordonnées monde : x vers l'est, z vers le sud) et outils de position.
import mapData from './data/map.json';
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

export const LAND_H = 0.32;
export const SEA_H = 0.02;
export const heightOf = (prov: string) => (PROV[prov]?.type === 'sea' ? SEA_H : LAND_H);

/** Position monde [x, y, z] d'un emplacement (centre du territoire ou côte précise). */
export function posOf(loc: string): [number, number, number] {
  const c = MAP.coasts[loc] ?? MAP.provinces[provOf(loc)]?.center ?? [0, 0];
  return [c[0], heightOf(provOf(loc)), -c[1]];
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
  if (p) return heightOf(p);
  if (isNeutralLand(x, z)) return LAND_H * 0.8;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const q = provinceAt(x + Math.cos(a) * 0.25, z + Math.sin(a) * 0.25);
    if (q && PROV[q].type !== 'sea') return LAND_H;
  }
  return SEA_H;
}

const fleetCache = new Map<string, [number, number, number]>();
/** Position d'une flotte : en mer, au large de sa côte (pas au milieu des terres). */
export function fleetPos(loc: string): [number, number, number] {
  const prov = provOf(loc);
  if (PROV[prov]?.type === 'sea') return posOf(loc);
  const hit = fleetCache.get(loc);
  if (hit) return hit;
  const [sx, , sz] = posOf(loc);
  const seas = new Set([...(FLEET_ADJ.get(loc) ?? [])].map(provOf).filter((p) => PROV[p]?.type === 'sea'));
  let best: [number, number, number] = [sx, SEA_H, sz];
  search: for (let r = 0.3; r < 5; r += 0.15) {
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r;
      const q = provinceAt(x, z);
      if (q && seas.has(q)) {
        // s'éloigner un peu du rivage
        const x2 = x + Math.cos(a) * 0.35, z2 = z + Math.sin(a) * 0.35;
        best = provinceAt(x2, z2) && seas.has(provinceAt(x2, z2)!) ? [x2, SEA_H, z2] : [x, SEA_H, z];
        break search;
      }
    }
  }
  fleetCache.set(loc, best);
  return best;
}

/** Capitale de chaque puissance (emplacement du palais des congrès). */
export const CAPITAL: Record<Power, string> = { AUS: 'vie', ENG: 'lon', FRA: 'par', GER: 'ber', ITA: 'rom', RUS: 'mos', TUR: 'con' };
export const PALACE_XZ: Record<Power, [number, number]> = {
  // coordonnées monde, à ~1 case de la capitale pour ne pas chevaucher le pion ni le drapeau
  AUS: [3.03, 3.13], ENG: [-7.25, -2.35], FRA: [-6.59, 2.6], GER: [1.52, -3.38],
  ITA: [0.46, 6.9], RUS: [15.77, -6.26], TUR: [8.68, 8.74],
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
