// Moteur de résolution des ordres de Diplomatie.
// Algorithme de résolution par hypothèses de Lucas Kruijswijk (recommandé par le DATC),
// avec la règle de Szykman pour les paradoxes de convoi et le mouvement circulaire.

import {
  ARMY_ADJ, FLEET_ADJ, HOME_CENTERS, POWERS, PROV, VICTORY_CENTERS,
  STARTING_UNITS, canReachProvince, provOf, resolveFleetDest, type Power, type Unit, type UnitType,
} from './map';
import type { Dislodged, GameState, Order, OrderResult, ResolvedOrder } from './types';

type Kind = 'H' | 'M' | 'S' | 'C';

interface Entry {
  unit: Unit;
  prov: string;
  kind: Kind;
  order: Order; // ordre tel que donné
  invalid: boolean;
  dest?: string; // territoire visé (M)
  destLoc?: string; // emplacement précis visé (côte) (M)
  convoy?: boolean; // déplacement par convoi (M)
  target?: string; // S : territoire soutenu ; C : territoire de départ de l'armée
  to?: string; // S : destination soutenue ; C : destination de l'armée
  matched?: boolean; // S/C : l'ordre de l'unité soutenue/convoyée correspond
}

export interface MovementResult {
  orders: ResolvedOrder[];
  units: Unit[]; // unités restées sur la carte (non délogées) après déplacement
  dislodged: Dislodged[];
  contested: string[];
}

const isCoastal = (prov: string) => PROV[prov]?.type === 'coast';
const isSea = (prov: string) => PROV[prov]?.type === 'sea';

function seaTouches(sea: string, prov: string): boolean {
  for (const l of FLEET_ADJ.get(sea) ?? []) if (provOf(l) === prov) return true;
  return false;
}

/** Normalise et valide l'ordre d'une unité. */
function buildEntry(unit: Unit, order: Order | undefined): Entry {
  const prov = provOf(unit.loc);
  const hold = (o: Order | undefined, invalid: boolean): Entry => ({
    unit, prov, kind: 'H', order: o ?? { type: 'H', loc: unit.loc }, invalid,
  });
  if (!order || order.type === 'H') return hold(order, false);
  if (order.type === 'M') {
    const toProv = provOf(order.to);
    if (toProv === prov || !PROV[toProv]) return hold(order, true);
    if (unit.type === 'F') {
      const destLoc = resolveFleetDest(unit.loc, order.to);
      if (!destLoc) return hold(order, true);
      return { unit, prov, kind: 'M', order, invalid: false, dest: toProv, destLoc, convoy: false };
    }
    if (isSea(toProv)) return hold(order, true);
    const adjacent = ARMY_ADJ.get(prov)?.has(toProv) ?? false;
    if (!adjacent || order.viaConvoy) {
      if (!isCoastal(prov) || !isCoastal(toProv)) return adjacent ? { unit, prov, kind: 'M', order, invalid: false, dest: toProv, destLoc: toProv, convoy: false } : hold(order, true);
      return { unit, prov, kind: 'M', order, invalid: false, dest: toProv, destLoc: toProv, convoy: true };
    }
    return { unit, prov, kind: 'M', order, invalid: false, dest: toProv, destLoc: toProv, convoy: false };
  }
  if (order.type === 'S') {
    const target = provOf(order.target);
    const to = order.to ? provOf(order.to) : undefined;
    const aim = to ?? target;
    if (aim === prov || target === prov || !canReachProvince(unit.type, unit.loc, aim)) return hold(order, true);
    return { unit, prov, kind: 'S', order, invalid: false, target, to };
  }
  if (order.type === 'C') {
    const from = provOf(order.from);
    const to = provOf(order.to);
    if (unit.type !== 'F' || !isSea(prov) || !isCoastal(from) || !isCoastal(to) || from === to) return hold(order, true);
    return { unit, prov, kind: 'C', order, invalid: false, target: from, to };
  }
  return hold(order, true);
}

export function adjudicateMovement(state: GameState, orders: Partial<Record<Power, Order[]>>): MovementResult {
  // 1. Associer chaque unité à son ordre
  const entries: Entry[] = state.units.map((u) => {
    const list = orders[u.power] ?? [];
    const o = list.find((x) => 'loc' in x && provOf(x.loc) === provOf(u.loc));
    return buildEntry(u, o);
  });
  const n = entries.length;
  const at = new Map<string, number>();
  entries.forEach((e, i) => at.set(e.prov, i));

  // 2. Correspondance des convois / soutiens
  for (const e of entries) {
    if (e.kind === 'C') {
      const a = at.get(e.target!);
      const ae = a !== undefined ? entries[a] : undefined;
      e.matched = !!ae && ae.unit.type === 'A' && ae.kind === 'M' && ae.dest === e.to;
    }
  }
  // Une armée adjacente convoyée par une flotte de sa propre puissance passe par le convoi
  for (const e of entries) {
    if (e.kind === 'M' && e.unit.type === 'A' && !e.convoy) {
      const own = entries.some((c) => c.kind === 'C' && c.matched && c.target === e.prov && c.to === e.dest && c.unit.power === e.unit.power);
      if (own) e.convoy = true;
    }
  }
  for (const e of entries) {
    if (e.kind === 'S') {
      const t = at.get(e.target!);
      const te = t !== undefined ? entries[t] : undefined;
      if (!te) e.matched = false;
      else if (e.to === undefined) e.matched = te.kind !== 'M';
      else e.matched = te.kind === 'M' && te.dest === e.to;
    }
  }

  const movesTo = new Map<string, number[]>();
  entries.forEach((e, i) => {
    if (e.kind === 'M') {
      if (!movesTo.has(e.dest!)) movesTo.set(e.dest!, []);
      movesTo.get(e.dest!)!.push(i);
    }
  });
  const supportsOf = (i: number): number[] => {
    const e = entries[i];
    const res: number[] = [];
    entries.forEach((s, j) => {
      if (s.kind !== 'S' || !s.matched || s.target !== e.prov) return;
      if (e.kind === 'M' ? s.to === e.dest : s.to === undefined) res.push(j);
    });
    return res;
  };
  const supCache = entries.map((_, i) => supportsOf(i));

  // 3. Résolution
  const UNRES = 0, GUESS = 1, RES = 2;
  const result: boolean[] = new Array(n).fill(false);
  const stateArr: number[] = new Array(n).fill(UNRES);
  const deps: number[] = [];

  const headToHead = (i: number): number | undefined => {
    const e = entries[i];
    if (e.kind !== 'M' || e.convoy) return undefined;
    const d = at.get(e.dest!);
    if (d === undefined) return undefined;
    const de = entries[d];
    if (de.kind === 'M' && !de.convoy && de.dest === e.prov) return d;
    return undefined;
  };

  const pathOk = (i: number): boolean => {
    const e = entries[i];
    if (!e.convoy) return true;
    const fleets = entries
      .map((c, j) => ({ c, j }))
      .filter(({ c }) => c.kind === 'C' && c.matched && c.target === e.prov && c.to === e.dest);
    // Parcours en largeur sur les flottes qui tiennent leur convoi
    const visited = new Set<number>();
    const queue: number[] = [];
    for (const { c, j } of fleets) if (seaTouches(c.prov, e.prov)) { visited.add(j); queue.push(j); }
    while (queue.length) {
      const j = queue.shift()!;
      if (!resolve(j)) continue;
      const c = entries[j];
      if (seaTouches(c.prov, e.dest!)) return true;
      for (const { c: c2, j: j2 } of fleets) {
        if (!visited.has(j2) && FLEET_ADJ.get(c.prov)?.has(c2.prov)) { visited.add(j2); queue.push(j2); }
      }
    }
    return false;
  };

  const countSupports = (i: number, exclude?: Power): number =>
    supCache[i].filter((s) => (exclude ? entries[s].unit.power !== exclude : true) && resolve(s)).length;

  const attackStrength = (i: number): number => {
    if (!pathOk(i)) return 0;
    const e = entries[i];
    const d = at.get(e.dest!);
    if (d === undefined) return 1 + countSupports(i);
    const de = entries[d];
    if (de.kind === 'M' && headToHead(i) === undefined && resolve(d)) return 1 + countSupports(i);
    if (de.unit.power === e.unit.power) return 0;
    return 1 + countSupports(i, de.unit.power);
  };

  const holdStrength = (prov: string): number => {
    const d = at.get(prov);
    if (d === undefined) return 0;
    if (entries[d].kind === 'M') return resolve(d) ? 0 : 1;
    return 1 + countSupports(d);
  };

  const preventStrength = (j: number): number => {
    if (!pathOk(j)) return 0;
    const o = headToHead(j);
    if (o !== undefined && resolve(o)) return 0;
    return 1 + countSupports(j);
  };

  const adjudicate = (i: number): boolean => {
    const e = entries[i];
    if (e.kind === 'H') return true;
    if (e.kind === 'M') {
      const a = attackStrength(i);
      const o = headToHead(i);
      if (o !== undefined) {
        if (a <= 1 + countSupports(o)) return false;
      } else if (a <= holdStrength(e.dest!)) return false;
      for (const j of movesTo.get(e.dest!) ?? []) {
        if (j !== i && a <= preventStrength(j)) return false;
      }
      return true;
    }
    if (e.kind === 'S') {
      for (const j of movesTo.get(e.prov) ?? []) {
        const a = entries[j];
        if (a.unit.power === e.unit.power) continue;
        if (e.to !== undefined && a.prov === e.to) continue;
        if (!pathOk(j)) continue;
        return false;
      }
      for (const j of movesTo.get(e.prov) ?? []) if (resolve(j)) return false;
      return true;
    }
    // Convoi : tient tant que la flotte n'est pas délogée
    for (const j of movesTo.get(e.prov) ?? []) if (resolve(j)) return false;
    return true;
  };

  const backupRule = (from: number) => {
    const cycle = deps.slice(from);
    const hasConvoy = cycle.some((i) => entries[i].kind === 'C');
    if (hasConvoy) {
      // Règle de Szykman : le convoi paradoxal échoue
      for (const i of cycle) {
        if (entries[i].kind === 'C') { result[i] = false; stateArr[i] = RES; }
        else stateArr[i] = UNRES;
      }
    } else {
      // Mouvement circulaire : tous les déplacements réussissent
      for (const i of cycle) {
        if (entries[i].kind === 'M') { result[i] = true; stateArr[i] = RES; }
        else stateArr[i] = UNRES;
      }
    }
    deps.length = from;
  };

  function resolve(i: number): boolean {
    if (stateArr[i] === RES) return result[i];
    if (stateArr[i] === GUESS) {
      if (!deps.includes(i)) deps.push(i);
      return result[i];
    }
    const old = deps.length;
    result[i] = false;
    stateArr[i] = GUESS;
    const first = adjudicate(i);
    if (deps.length === old) {
      if (stateArr[i] !== RES) { result[i] = first; stateArr[i] = RES; }
      return first;
    }
    if (deps[old] !== i) {
      deps.push(i);
      result[i] = first;
      return first;
    }
    for (const d of deps.slice(old)) stateArr[d] = UNRES;
    deps.length = old;
    result[i] = true;
    stateArr[i] = GUESS;
    const second = adjudicate(i);
    if (first === second) {
      for (const d of deps.slice(old)) stateArr[d] = UNRES;
      deps.length = old;
      result[i] = first;
      stateArr[i] = RES;
      return first;
    }
    backupRule(old);
    return resolve(i);
  }

  for (let i = 0; i < n; i++) resolve(i);

  // 4. Résultats
  const dislodgedBy = new Map<number, number>();
  entries.forEach((e, i) => {
    const moved = e.kind === 'M' && result[i];
    if (moved) return;
    for (const j of movesTo.get(e.prov) ?? []) if (result[j]) dislodgedBy.set(i, j);
  });

  const units: Unit[] = [];
  const dislodged: Dislodged[] = [];
  const resolved: ResolvedOrder[] = [];
  entries.forEach((e, i) => {
    const by = dislodgedBy.get(i);
    if (by !== undefined) {
      dislodged.push({ unit: e.unit, attackerFrom: entries[by].prov, attackerConvoyed: !!entries[by].convoy });
    } else if (e.kind === 'M' && result[i]) {
      units.push({ ...e.unit, loc: e.destLoc! });
    } else {
      units.push({ ...e.unit });
    }
    let r: OrderResult;
    if (e.invalid) r = 'invalid';
    else if (e.kind === 'H') r = 'ok';
    else if (e.kind === 'M') r = result[i] ? 'ok' : e.convoy && !pathOk(i) ? 'disrupted' : 'bounce';
    else if (e.kind === 'S') r = !e.matched ? 'void' : result[i] ? 'ok' : 'cut';
    else r = !e.matched ? 'void' : result[i] ? 'ok' : 'disrupted';
    const order: Order = e.kind === 'M' && e.unit.type === 'F' ? { ...(e.order as Order & { type: 'M' }), to: e.destLoc! } : e.order;
    resolved.push({ power: e.unit.power, unitType: e.unit.type, order, result: r, dislodged: by !== undefined || undefined });
  });

  const occupied = new Set(units.map((u) => provOf(u.loc)));
  const contested: string[] = [];
  for (const [prov, list] of movesTo) {
    if (occupied.has(prov)) continue;
    if (list.some((j) => !result[j] && pathOk(j))) contested.push(prov);
  }

  return { orders: resolved, units, dislodged, contested };
}

/** Destinations de retraite possibles pour une unité délogée. */
export function retreatOptions(state: GameState, d: Dislodged): string[] {
  const occupied = new Set(state.units.map((u) => provOf(u.loc)));
  const adj = d.unit.type === 'A' ? [...(ARMY_ADJ.get(provOf(d.unit.loc)) ?? [])] : [...(FLEET_ADJ.get(d.unit.loc) ?? [])];
  return adj.filter((l) => {
    const p = provOf(l);
    if (occupied.has(p)) return false;
    if (state.contested.includes(p)) return false;
    if (p === d.attackerFrom && !d.attackerConvoyed) return false;
    return true;
  });
}

export function adjudicateRetreats(state: GameState, orders: Partial<Record<Power, Order[]>>): { orders: ResolvedOrder[]; units: Unit[] } {
  const wanted: { d: Dislodged; to?: string; order: Order; invalid: boolean }[] = state.dislodged.map((d) => {
    const o = (orders[d.unit.power] ?? []).find((x) => 'loc' in x && provOf(x.loc) === provOf(d.unit.loc));
    if (!o || o.type !== 'R') return { d, order: o ?? { type: 'D', loc: d.unit.loc }, invalid: !!o && o.type !== 'D' };
    const opts = retreatOptions(state, d);
    let to: string | null = o.to;
    if (d.unit.type === 'F') to = resolveFleetDest(d.unit.loc, o.to);
    if (!to || !opts.includes(to)) return { d, order: o, invalid: true };
    return { d, to, order: { ...o, to }, invalid: false };
  });
  const counts = new Map<string, number>();
  for (const w of wanted) if (w.to) counts.set(provOf(w.to), (counts.get(provOf(w.to)) ?? 0) + 1);
  const units = state.units.map((u) => ({ ...u }));
  const res: ResolvedOrder[] = wanted.map((w) => {
    if (w.to && counts.get(provOf(w.to)) === 1) {
      units.push({ ...w.d.unit, loc: w.to });
      return { power: w.d.unit.power, unitType: w.d.unit.type, order: w.order, result: 'ok' };
    }
    const r: OrderResult = w.invalid ? 'invalid' : w.order.type === 'R' ? 'bounce' : 'disbanded';
    return { power: w.d.unit.power, unitType: w.d.unit.type, order: w.order, result: r === 'bounce' ? 'disbanded' : r, note: r === 'bounce' ? 'retraite simultanée : dissoute' : undefined };
  });
  return { orders: res, units };
}

/** Nombre de constructions (positif) ou de dissolutions (négatif) par puissance. */
export function adjustmentCounts(state: GameState): Record<Power, number> {
  const out = {} as Record<Power, number>;
  for (const p of POWERS) {
    const c = Object.values(state.centers).filter((x) => x === p).length;
    const u = state.units.filter((x) => x.power === p).length;
    out[p] = c - u;
  }
  return out;
}

/** Emplacements de construction disponibles pour une puissance. */
export function buildSites(state: GameState, power: Power): string[] {
  const occupied = new Set(state.units.map((u) => provOf(u.loc)));
  return HOME_CENTERS[power].filter((c) => state.centers[c] === power && !occupied.has(c));
}

export function canBuild(state: GameState, power: Power, loc: string, type: UnitType): boolean {
  const prov = provOf(loc);
  if (!buildSites(state, power).includes(prov)) return false;
  const p = PROV[prov];
  if (type === 'A') return loc === prov;
  if (p.type !== 'coast') return false;
  if (p.coasts) return loc !== prov && p.coasts.includes(loc.split('/')[1]);
  return loc === prov;
}

function distanceToHome(unit: Unit, state: GameState): number {
  const homes = new Set(HOME_CENTERS[unit.power].filter((c) => state.centers[c] === unit.power));
  if (homes.size === 0) return 0;
  const start = provOf(unit.loc);
  const seen = new Set([start]);
  let frontier = [start];
  let dist = 0;
  while (frontier.length) {
    if (frontier.some((p) => homes.has(p))) return dist;
    const next: string[] = [];
    for (const p of frontier) {
      const ns = new Set<string>([...(ARMY_ADJ.get(p) ?? [])]);
      for (const [loc, set] of FLEET_ADJ) if (provOf(loc) === p) for (const l of set) ns.add(provOf(l));
      for (const q of ns) if (!seen.has(q)) { seen.add(q); next.push(q); }
    }
    frontier = next;
    dist++;
  }
  return 99;
}

export function adjudicateAdjustments(state: GameState, orders: Partial<Record<Power, Order[]>>): { orders: ResolvedOrder[]; units: Unit[] } {
  const counts = adjustmentCounts(state);
  let units = state.units.map((u) => ({ ...u }));
  const res: ResolvedOrder[] = [];
  for (const power of POWERS) {
    const delta = counts[power];
    const list = orders[power] ?? [];
    if (delta > 0) {
      let left = delta;
      const used = new Set<string>();
      for (const o of list) {
        if (left <= 0) break;
        if (o.type === 'W') { left--; res.push({ power, unitType: 'A', order: o, result: 'ok' }); continue; }
        if (o.type !== 'B') continue;
        const prov = provOf(o.loc);
        const tmp = { ...state, units };
        if (used.has(prov) || !canBuild(tmp, power, o.loc, o.unit)) {
          res.push({ power, unitType: o.unit, order: o, result: 'invalid' });
          continue;
        }
        used.add(prov);
        units.push({ type: o.unit, power, loc: o.loc });
        res.push({ power, unitType: o.unit, order: o, result: 'ok' });
        left--;
      }
    } else if (delta < 0) {
      let left = -delta;
      for (const o of list) {
        if (left <= 0) break;
        if (o.type !== 'D') continue;
        const idx = units.findIndex((u) => u.power === power && provOf(u.loc) === provOf(o.loc));
        if (idx < 0) { res.push({ power, unitType: 'A', order: o, result: 'invalid' }); continue; }
        const [u] = units.splice(idx, 1);
        res.push({ power, unitType: u.type, order: { type: 'D', loc: u.loc }, result: 'ok' });
        left--;
      }
      // Désordre civil : dissoudre les unités les plus éloignées
      while (left > 0) {
        const mine = units.filter((u) => u.power === power);
        mine.sort((a, b) => distanceToHome(b, state) - distanceToHome(a, state) || (a.type === b.type ? 0 : a.type === 'F' ? -1 : 1) || a.loc.localeCompare(b.loc));
        const u = mine[0];
        units = units.filter((x) => x !== u);
        res.push({ power, unitType: u.type, order: { type: 'D', loc: u.loc }, result: 'ok', note: 'désordre civil' });
        left--;
      }
    }
  }
  return { orders: res, units };
}

/** Met à jour la propriété des centres (après l'automne). */
export function updateCenters(state: GameState): Record<string, Power> {
  const centers = { ...state.centers };
  for (const u of state.units) {
    const p = provOf(u.loc);
    if (PROV[p]?.sc) centers[p] = u.power;
  }
  return centers;
}

export function winnerOf(centers: Record<string, Power>): Power | null {
  for (const p of POWERS) if (Object.values(centers).filter((x) => x === p).length >= VICTORY_CENTERS) return p;
  return null;
}

export function needsAdjustment(state: GameState): boolean {
  const counts = adjustmentCounts(state);
  return POWERS.some((p) => counts[p] < 0 || (counts[p] > 0 && buildSites(state, p).length > 0));
}

/** Puissances qui ont quelque chose à ordonner dans la phase courante. */
export function powersToAct(state: GameState): Power[] {
  if (state.phase === 'M') return POWERS.filter((p) => state.units.some((u) => u.power === p));
  if (state.phase === 'R') return POWERS.filter((p) => state.dislodged.some((d) => d.unit.power === p));
  const counts = adjustmentCounts(state);
  return POWERS.filter((p) => counts[p] < 0 || (counts[p] > 0 && buildSites(state, p).length > 0));
}

export function initialState(): GameState {
  const centers: Record<string, Power> = {};
  for (const p of POWERS) for (const c of HOME_CENTERS[p]) centers[c] = p;
  return {
    year: 1901, season: 'S', phase: 'M',
    units: STARTING_UNITS.map((u) => ({ ...u })),
    centers, dislodged: [], contested: [],
  };
}

export interface PhaseOutcome {
  orders: ResolvedOrder[];
  next: GameState;
  /** Positions après déplacement (avant retraites), utile pour l'animation */
  afterMove?: Unit[];
}

/** Résout la phase courante et calcule l'état suivant. */
export function processPhase(state: GameState, orders: Partial<Record<Power, Order[]>>): PhaseOutcome {
  if (state.phase === 'M') {
    const r = adjudicateMovement(state, orders);
    const base: GameState = { ...state, units: r.units, dislodged: r.dislodged, contested: r.contested };
    if (r.dislodged.length) return { orders: r.orders, next: { ...base, phase: 'R' }, afterMove: r.units };
    return { orders: r.orders, next: afterSeason(base), afterMove: r.units };
  }
  if (state.phase === 'R') {
    const r = adjudicateRetreats(state, orders);
    return { orders: r.orders, next: afterSeason({ ...state, units: r.units, dislodged: [], contested: [] }) };
  }
  const r = adjudicateAdjustments(state, orders);
  return { orders: r.orders, next: { ...state, units: r.units, year: state.year + 1, season: 'S', phase: 'M', dislodged: [], contested: [] } };
}

function afterSeason(s: GameState): GameState {
  const clean = { ...s, dislodged: [], contested: [] };
  if (s.season === 'S') return { ...clean, season: 'F', phase: 'M' };
  const centers = updateCenters(clean);
  const withCenters: GameState = { ...clean, centers };
  const w = winnerOf(centers);
  if (w) return { ...withCenters, season: 'W', phase: 'A', winner: w };
  if (needsAdjustment(withCenters)) return { ...withCenters, season: 'W', phase: 'A' };
  return { ...withCenters, year: s.year + 1, season: 'S', phase: 'M' };
}
