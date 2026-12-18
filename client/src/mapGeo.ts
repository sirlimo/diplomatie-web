import mapData from './data/map.json';
import { PROV, provOf } from '@diplo/shared';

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
