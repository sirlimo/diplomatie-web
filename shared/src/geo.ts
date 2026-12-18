// Géométrie de la carte (coordonnées monde : x vers l'est, z vers le sud) et outils de position.
import mapData from './data/map.json';
import { PROV, PROVINCES, provOf, type Power } from './map';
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

/** Territoire sous un point monde (x, z), ou null (terre neutre / hors carte). */
export function provinceAt(x: number, z: number): string | null {
  const y = -z;
  for (const p of PROVINCES) {
    for (const poly of MAP.provinces[p.id].polys) {
      if (inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h))) return p.id;
    }
  }
  return null;
}

/** Capitale de chaque puissance (emplacement du palais des congrès). */
export const CAPITAL: Record<Power, string> = { AUS: 'vie', ENG: 'lon', FRA: 'par', GER: 'ber', ITA: 'rom', RUS: 'mos', TUR: 'con' };
export const PALACE_XZ: Record<Power, [number, number]> = {
  AUS: geoXZ(16.6, 47.0), ENG: geoXZ(-1.0, 51.3), FRA: geoXZ(2.9, 49.0), GER: geoXZ(14.0, 53.2),
  ITA: geoXZ(12.2, 42.6), RUS: geoXZ(36.3, 56.4), TUR: geoXZ(26.4, 41.8),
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
export function groundAt(x: number, z: number): number {
  const p = provinceAt(x, z);
  return p ? heightOf(p) : LAND_H * 0.8;
}
