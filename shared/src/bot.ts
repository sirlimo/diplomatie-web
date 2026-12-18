// Bot simple : vise les centres de ravitaillement libres ou ennemis et se soutient.
import { adjustmentCounts, buildSites, retreatOptions } from './adjudicator';
import { ARMY_ADJ, FLEET_ADJ, PROV, moveTargets, provOf, type Power } from './map';
import type { GameState, Order } from './types';

export function botOrders(state: GameState, power: Power, rand: () => number = Math.random): Order[] {
  if (state.phase === 'R') return botRetreats(state, power, rand);
  if (state.phase === 'A') return botAdjustments(state, power, rand);
  return botMoves(state, power, rand);
}

function neighbors(prov: string): string[] {
  const s = new Set<string>(ARMY_ADJ.get(prov) ?? []);
  for (const [loc, set] of FLEET_ADJ) if (provOf(loc) === prov) for (const l of set) s.add(provOf(l));
  return [...s];
}

function botMoves(state: GameState, power: Power, rand: () => number): Order[] {
  const mine = state.units.filter((u) => u.power === power);
  const occupant = new Map(state.units.map((u) => [provOf(u.loc), u]));
  const claimed = new Set<string>();
  const orders: Order[] = [];
  const moving = new Map<string, string>(); // prov d'origine -> destination
  const score = (dest: string): number => {
    const p = provOf(dest);
    const info = PROV[p];
    let s = rand() * 2;
    if (info.sc && state.centers[p] !== power) s += 10;
    if (info.sc && state.centers[p] === power) s += 1;
    const occ = occupant.get(p);
    if (occ && occ.power !== power) s -= 4;
    if (neighbors(p).some((q) => PROV[q].sc && state.centers[q] !== power)) s += 2;
    return s;
  };
  // Les unités les plus « offensives » choisissent d'abord
  const ranked = mine
    .map((u) => ({ u, opts: moveTargets(u.type, u.loc).map((d) => ({ d, s: score(d) })).sort((a, b) => b.s - a.s) }))
    .sort((a, b) => (b.opts[0]?.s ?? 0) - (a.opts[0]?.s ?? 0));
  for (const { u, opts } of ranked) {
    const here = provOf(u.loc);
    // En automne, rester sur un centre qu'on est en train de prendre
    if (state.season === 'F' && PROV[here].sc && state.centers[here] !== power) {
      claimed.add(here);
      continue;
    }
    const pick = opts.find(({ d }) => {
      const p = provOf(d);
      if (claimed.has(p)) return false;
      const occ = occupant.get(p);
      return !(occ && occ.power === power);
    });
    if (pick && pick.s > 3) {
      claimed.add(provOf(pick.d));
      moving.set(here, provOf(pick.d));
      orders.push({ type: 'M', loc: u.loc, to: pick.d });
    } else {
      claimed.add(here);
    }
  }
  // Soutiens : les unités immobiles soutiennent une attaque voisine
  for (const u of mine) {
    const here = provOf(u.loc);
    if (moving.has(here)) continue;
    let done = false;
    for (const [from, to] of moving) {
      const occ = occupant.get(to);
      if (!occ || occ.power === power) continue;
      if (moveTargets(u.type, u.loc).some((d) => provOf(d) === to)) {
        orders.push({ type: 'S', loc: u.loc, target: from, to });
        done = true;
        break;
      }
    }
    if (!done) orders.push({ type: 'H', loc: u.loc });
  }
  return orders;
}

function botRetreats(state: GameState, power: Power, rand: () => number): Order[] {
  const taken = new Set<string>();
  return state.dislodged.filter((d) => d.unit.power === power).map((d) => {
    const opts = retreatOptions(state, d).filter((o) => !taken.has(provOf(o)));
    if (!opts.length) return { type: 'D', loc: d.unit.loc } as Order;
    opts.sort((a, b) => (PROV[provOf(b)].sc ? 1 : 0) - (PROV[provOf(a)].sc ? 1 : 0) || rand() - 0.5);
    taken.add(provOf(opts[0]));
    return { type: 'R', loc: d.unit.loc, to: opts[0] } as Order;
  });
}

function botAdjustments(state: GameState, power: Power, rand: () => number): Order[] {
  const delta = adjustmentCounts(state)[power];
  if (delta > 0) {
    return buildSites(state, power).slice(0, delta).map((site) => {
      const p = PROV[site];
      if (p.type === 'coast' && rand() < 0.4) {
        const loc = p.coasts ? `${site}/${p.coasts[Math.floor(rand() * p.coasts.length)]}` : site;
        return { type: 'B', loc, unit: 'F' } as Order;
      }
      return { type: 'B', loc: site, unit: 'A' } as Order;
    });
  }
  // Dissolutions : laisser le désordre civil choisir les unités éloignées
  return [];
}
