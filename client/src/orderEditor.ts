// Logique de saisie des ordres au clic sur la carte.
import {
  ARMY_ADJ, FLEET_ADJ, PROV, buildSites, canReachProvince, provOf, retreatOptions,
  type GameState, type Order, type Power, type Unit,
} from '@diplo/shared';

export type Mode = 'move' | 'support' | 'convoy';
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

/** Territoires à mettre en évidence pour l'étape en cours. */
export function highlights(state: GameState, power: Power, ed: Editor): string[] {
  if (state.phase === 'M') {
    if (!ed.sel) return state.units.filter((u) => u.power === power).map((u) => provOf(u.loc));
    const u = unitAt(state, provOf(ed.sel));
    if (!u) return [];
    if (ed.mode === 'move') {
      const set = new Set<string>();
      if (u.type === 'A') {
        for (const p of ARMY_ADJ.get(provOf(u.loc)) ?? []) set.add(p);
        if (PROV[provOf(u.loc)].type === 'coast') for (const p of Object.values(PROV)) if (p.type === 'coast' && p.id !== provOf(u.loc)) set.add(p.id);
      } else for (const l of FLEET_ADJ.get(u.loc) ?? []) set.add(provOf(l));
      return [...set];
    }
    if (ed.mode === 'support') {
      if (!ed.supTarget) return state.units.filter((x) => x !== u).map((x) => provOf(x.loc));
      return Object.keys(PROV).filter((p) => p === ed.supTarget || canReachProvince(u.type, u.loc, p));
    }
    if (ed.mode === 'convoy') {
      if (!ed.supTarget) return state.units.filter((x) => x.type === 'A' && PROV[provOf(x.loc)].type === 'coast').map((x) => provOf(x.loc));
      return Object.values(PROV).filter((p) => p.type === 'coast' && p.id !== ed.supTarget).map((p) => p.id);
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
      if (own && own.power === power) return { editor: { mode: 'move', sel: own.loc } };
      return { editor: ed };
    }
    const u = unitAt(state, provOf(ed.sel))!;
    if (ed.mode === 'move') {
      if (prov === provOf(u.loc)) return { editor: emptyEditor, order: { type: 'H', loc: u.loc } };
      if (u.type === 'A') {
        if (ARMY_ADJ.get(provOf(u.loc))?.has(prov)) return { editor: emptyEditor, order: { type: 'M', loc: u.loc, to: prov } };
        if (PROV[provOf(u.loc)].type === 'coast' && PROV[prov].type === 'coast') return { editor: emptyEditor, order: { type: 'M', loc: u.loc, to: prov, viaConvoy: true } };
      } else {
        const opts = [...(FLEET_ADJ.get(u.loc) ?? [])].filter((l) => provOf(l) === prov);
        if (opts.length === 1) return { editor: emptyEditor, order: { type: 'M', loc: u.loc, to: opts[0] } };
        if (opts.length > 1) return { editor: { ...ed, coastChoice: { loc: u.loc, options: opts, kind: 'M' } } };
      }
      if (own && own.power === power) return { editor: { mode: 'move', sel: own.loc } };
      // clic hors de portée : on désélectionne
      return { editor: emptyEditor };
    }
    if (ed.mode === 'support') {
      if (!ed.supTarget) {
        if (unitAt(state, prov) && prov !== provOf(u.loc)) return { editor: { ...ed, supTarget: prov } };
        return { editor: ed };
      }
      if (prov === ed.supTarget) return { editor: emptyEditor, order: { type: 'S', loc: u.loc, target: ed.supTarget } };
      if (canReachProvince(u.type, u.loc, prov)) return { editor: emptyEditor, order: { type: 'S', loc: u.loc, target: ed.supTarget, to: prov } };
      return { editor: ed };
    }
    if (ed.mode === 'convoy') {
      if (!ed.supTarget) {
        const a = unitAt(state, prov);
        if (a?.type === 'A') return { editor: { ...ed, supTarget: prov } };
        return { editor: ed };
      }
      if (PROV[prov].type === 'coast' && prov !== ed.supTarget) return { editor: emptyEditor, order: { type: 'C', loc: u.loc, from: ed.supTarget, to: prov } };
      return { editor: ed };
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
