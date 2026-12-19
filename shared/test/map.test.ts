// La carte dessinée doit respecter exactement le graphe des adjacences des règles :
// deux territoires partagent une frontière dessinée si et seulement si ils sont adjacents.
import { describe, expect, it } from 'vitest';
import { ARMY_ADJ, FLEET_ADJ, PROVINCES, provOf } from '../src/map';
import { MAP } from '../src/geo';

const key = (a: string, b: string) => [a, b].sort().join('-');

describe('découpage de la carte', () => {
  it('les frontières dessinées correspondent au graphe officiel', () => {
    const rules = new Set<string>();
    for (const [a, s] of [...ARMY_ADJ, ...FLEET_ADJ]) for (const b of s) if (provOf(a) !== provOf(b)) rules.add(key(provOf(a), provOf(b)));
    // les frontières étant des arcs partagés, deux voisins ont au moins une arête (deux sommets consécutifs) en commun
    const edgesOf = (id: string) => {
      const out = new Set<string>();
      for (const poly of MAP.provinces[id].polys) for (const ring of poly) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i].join(','), b = ring[(i + 1) % ring.length].join(',');
          out.add(a < b ? `${a}|${b}` : `${b}|${a}`);
        }
      }
      return out;
    };
    const edges = Object.fromEntries(PROVINCES.map((p) => [p.id, edgesOf(p.id)]));
    const drawn = new Set<string>();
    for (const a of PROVINCES) for (const b of PROVINCES) {
      if (a.id >= b.id) continue;
      for (const e of edges[a.id]) if (edges[b.id].has(e)) { drawn.add(key(a.id, b.id)); break; }
    }
    expect([...rules].filter((k) => !drawn.has(k))).toEqual([]);
    expect([...drawn].filter((k) => !rules.has(k))).toEqual([]);
  });
});
