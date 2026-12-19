// Logique de saisie des ordres au clic sur la carte.
import {
  ARMY_ADJ, FLEET_ADJ, PROV, buildSites, canReachProvince, provOf, retreatOptions,
  type GameState, type Order, type Power, type Unit,
} from '@diplo/shared';

/** choose : unité sélectionnée, menu d'ordres ouvert ; puis le type d'ordre choisi. */
export type Mode = 'choose' | 'move' | 'support' | 'convoy';
export interface Editor {
  sel?: string; // emplacement de l'unité sélectionnée (ou site de construction en hiver)
  mode: Mode;
  supTarget?: string; // territoire de l'unité soutenue / convoyée
  coastChoice?: { loc: string; options: string[]; kind: 'M' | 'R' | 'B' };
}
export const emptyEditor: Editor = { mode: 'move' };

export function setOrder(orders: Order[], o: Order): Order[] {
  if (o.type === 'W') return [...orders, o];
  const key = provOf((o as { loc: string }).loc);
  return [...orders.filter((x) => x.type === 'W' || provOf(x.loc) !== key), o];
}

export function removeOrder(orders: Order[], loc: string): Order[] {
  return orders.filter((x) => x.type === 'W' || provOf(x.loc) !== provOf(loc));
}

const unitAt = (state: GameState, prov: string): Unit | undefined => state.units.find((u) => provOf(u.loc) === prov);

/** Cases où une unité peut aller (convoi compris pour une armée côtière). */
function moveSet(state: GameState, u: Unit): Set<string> {
  const set = new Set<string>();
  if (u.type === 'A') {
    for (const p of ARMY_ADJ.get(provOf(u.loc)) ?? []) set.add(p);
    for (const p of convoyLandings(state, provOf(u.loc))) set.add(p);
  } else for (const l of FLEET_ADJ.get(u.loc) ?? []) set.add(provOf(l));
  set.delete(provOf(u.loc));
  return set;
}

/** Mers reliées par une chaîne de flottes à partir d'une mer de départ. */
function fleetChain(state: GameState, seeds: string[]): Set<string> {
  const fleetSeas = new Set(state.units.filter((x) => x.type === 'F' && PROV[provOf(x.loc)].type === 'sea').map((x) => provOf(x.loc)));
  const seen = new Set<string>();
  const stack = seeds.filter((s) => fleetSeas.has(s));
  while (stack.length) {
    const s = stack.pop()!;
    if (seen.has(s)) continue;
    seen.add(s);
    for (const n of FLEET_ADJ.get(s) ?? []) if (fleetSeas.has(provOf(n)) && !seen.has(provOf(n))) stack.push(provOf(n));
  }
  return seen;
}
const seasNextTo = (prov: string) => Object.values(PROV).filter((s) => s.type === 'sea' && [...(FLEET_ADJ.get(s.id) ?? [])].some((l) => provOf(l) === prov)).map((s) => s.id);
const coastsNextTo = (seas: Set<string>) => {
  const out = new Set<string>();
  for (const s of seas) for (const l of FLEET_ADJ.get(s) ?? []) if (PROV[provOf(l)].type === 'coast') out.add(provOf(l));
  return out;
};
/** Côtes qu'une armée côtière peut atteindre par convoi avec les flottes présentes. */
function convoyLandings(state: GameState, armyProv: string, via?: string): Set<string> {
  if (PROV[armyProv].type !== 'coast') return new Set();
  const chain = fleetChain(state, via ? [via] : seasNextTo(armyProv));
  if (via && !seasNextTo(armyProv).some((s) => chain.has(s))) return new Set();
  const out = coastsNextTo(chain);
  out.delete(armyProv);
  return out;
}

/** Unités qu'une unité peut soutenir : sur place si elle atteint leur case, ou vers une case commune. */
function supportTargets(state: GameState, u: Unit): string[] {
  const reach = (p: string) => canReachProvince(u.type, u.loc, p);
  return state.units.filter((x) => x !== u && (reach(provOf(x.loc)) || [...moveSet(state, x)].some((p) => p !== provOf(u.loc) && reach(p)))).map((x) => provOf(x.loc));
}
function supportDests(state: GameState, u: Unit, target: string): string[] {
  const t = unitAt(state, target);
  if (!t) return [];
  const out = [...moveSet(state, t)].filter((p) => p !== provOf(u.loc) && canReachProvince(u.type, u.loc, p));
  if (canReachProvince(u.type, u.loc, target)) out.push(target);
  return out;
}

/** Ordres possibles pour une unité (pas de convoi pour une armée ni pour une flotte à quai). */
export function canConvoyUnit(u: Unit | undefined): boolean {
  return !!u && u.type === 'F' && PROV[provOf(u.loc)].type === 'sea';
}

/** Territoires à mettre en évidence pour l'étape en cours. */
export function highlights(state: GameState, power: Power, ed: Editor): string[] {
  if (state.phase === 'M') {
    if (!ed.sel) return state.units.filter((u) => u.power === power).map((u) => provOf(u.loc));
    const u = unitAt(state, provOf(ed.sel));
    if (!u) return [];
    if (ed.mode === 'choose') return [];
    if (ed.mode === 'move') return [...moveSet(state, u)];
    if (ed.mode === 'support') {
      if (!ed.supTarget) return supportTargets(state, u);
      return supportDests(state, u, ed.supTarget);
    }
    if (ed.mode === 'convoy') {
      const sea = provOf(u.loc);
      if (!ed.supTarget) return state.units.filter((x) => x.type === 'A' && convoyLandings(state, provOf(x.loc), sea).size > 0).map((x) => provOf(x.loc));
      return [...convoyLandings(state, ed.supTarget, sea)];
    }
  }
  if (state.phase === 'R') {
    const mine = state.dislodged.filter((d) => d.unit.power === power);
    if (!ed.sel) return mine.map((d) => provOf(d.unit.loc));
    const d = mine.find((x) => x.unit.loc === ed.sel);
    return d ? retreatOptions(state, d).map(provOf) : [];
  }
  if (state.phase === 'A') {
    return [...buildSites(state, power), ...state.units.filter((u) => u.power === power).map((u) => provOf(u.loc))];
  }
  return [];
}

export interface ClickResult { editor: Editor; order?: Order; remove?: string }

export function clickProvince(state: GameState, power: Power, ed: Editor, prov: string, buildDelta: number): ClickResult {
  if (state.phase === 'M') {
    const own = unitAt(state, prov);
    if (!ed.sel) {
      if (own && own.power === power) return { editor: { mode: 'choose', sel: own.loc } };
      return { editor: ed };
    }
    const u = unitAt(state, provOf(ed.sel))!;
    if (ed.mode === 'choose') {
      if (own && own.power === power && own !== u) return { editor: { mode: 'choose', sel: own.loc } };
      return { editor: emptyEditor };
    }
    const hl = highlights(state, power, ed);
    if (ed.mode === 'move') {
      if (prov !== provOf(u.loc) && !hl.includes(prov)) {
        if (own && own.power === power) return { editor: { mode: 'choose', sel: own.loc } };
        return { editor: emptyEditor }; // clic sur une case grisée : on annule
      }
      if (prov === provOf(u.loc)) return { editor: emptyEditor, order: { type: 'H', loc: u.loc } };
      if (u.type === 'A') {
        if (ARMY_ADJ.get(provOf(u.loc))?.has(prov)) return { editor: emptyEditor, order: { type: 'M', loc: u.loc, to: prov } };
        if (PROV[provOf(u.loc)].type === 'coast' && PROV[prov].type === 'coast') return { editor: emptyEditor, order: { type: 'M', loc: u.loc, to: prov, viaConvoy: true } };
      } else {
        const opts = [...(FLEET_ADJ.get(u.loc) ?? [])].filter((l) => provOf(l) === prov);
        if (opts.length === 1) return { editor: emptyEditor, order: { type: 'M', loc: u.loc, to: opts[0] } };
        if (opts.length > 1) return { editor: { ...ed, coastChoice: { loc: u.loc, options: opts, kind: 'M' } } };
      }
      return { editor: ed };
    }
    if (ed.mode === 'support') {
      if (!ed.supTarget) {
        if (hl.includes(prov)) return { editor: { ...ed, supTarget: prov } };
        return { editor: emptyEditor };
      }
      if (!hl.includes(prov)) return { editor: emptyEditor };
      if (prov === ed.supTarget) return { editor: emptyEditor, order: { type: 'S', loc: u.loc, target: ed.supTarget } };
      if (canReachProvince(u.type, u.loc, prov)) return { editor: emptyEditor, order: { type: 'S', loc: u.loc, target: ed.supTarget, to: prov } };
      return { editor: ed };
    }
    if (ed.mode === 'convoy') {
      if (!ed.supTarget) {
        if (hl.includes(prov)) return { editor: { ...ed, supTarget: prov } };
        return { editor: emptyEditor };
      }
      if (hl.includes(prov)) return { editor: emptyEditor, order: { type: 'C', loc: u.loc, from: ed.supTarget, to: prov } };
      return { editor: emptyEditor };
    }
  }
  if (state.phase === 'R') {
    const mine = state.dislodged.filter((d) => d.unit.power === power);
    const clicked = mine.find((d) => provOf(d.unit.loc) === prov);
    if (!ed.sel) return clicked ? { editor: { mode: 'move', sel: clicked.unit.loc } } : { editor: ed };
    const d = mine.find((x) => x.unit.loc === ed.sel);
    if (!d) return { editor: emptyEditor };
    const opts = retreatOptions(state, d).filter((l) => provOf(l) === prov);
    if (opts.length === 1) return { editor: emptyEditor, order: { type: 'R', loc: d.unit.loc, to: opts[0] } };
    if (opts.length > 1) return { editor: { ...ed, coastChoice: { loc: d.unit.loc, options: opts, kind: 'R' } } };
    if (clicked) return { editor: { mode: 'move', sel: clicked.unit.loc } };
    return { editor: ed };
  }
  if (state.phase === 'A') {
    if (buildDelta > 0 && buildSites(state, power).includes(prov)) return { editor: { mode: 'move', sel: prov } };
    const own = unitAt(state, prov);
    if (buildDelta < 0 && own && own.power === power) return { editor: emptyEditor, order: { type: 'D', loc: own.loc } };
  }
  return { editor: ed };
}
