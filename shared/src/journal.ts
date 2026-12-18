// « Journal de l'époque » : un résumé en style presse 1900 de chaque phase résolue.
import { PROV, POWER_INFO, provOf, type Power } from './map';
import type { GameState, ResolvedOrder } from './types';

const pick = <T>(arr: T[], seed: number) => arr[Math.abs(seed) % arr.length];

export function writeJournal(before: GameState, orders: ResolvedOrder[], after: GameState): string[] {
  const lines: string[] = [];
  let seed = before.year * 7 + orders.length;
  const name = (p: Power) => POWER_INFO[p].name;

  if (before.phase === 'M') {
    for (const o of orders) {
      if (o.order.type !== 'M' || o.result !== 'ok') continue;
      const dest = provOf(o.order.to);
      const victim = orders.find((x) => x.dislodged && 'loc' in x.order && provOf(x.order.loc) === dest);
      if (victim) {
        lines.push(pick([
          `Coup de tonnerre : les troupes ${POWER_INFO[o.power].adj}es chassent l'occupant de ${PROV[dest].name} !`,
          `${PROV[dest].name} tombe aux mains de ${name(o.power)} après de rudes combats.`,
        ], seed++));
      }
    }
    const bounces = new Map<string, Power[]>();
    for (const o of orders) {
      if (o.order.type === 'M' && o.result === 'bounce') {
        const d = provOf(o.order.to);
        bounces.set(d, [...(bounces.get(d) ?? []), o.power]);
      }
    }
    for (const [prov, ps] of bounces) {
      const uniq = [...new Set(ps)];
      if (uniq.length > 1) lines.push(`Impasse à ${PROV[prov].name} : ${uniq.map(name).join(' et ')} se neutralisent.`);
    }
    const cuts = orders.filter((o) => o.result === 'cut');
    if (cuts.length) lines.push(pick([
      `Dans les chancelleries, on murmure que ${cuts.length > 1 ? 'plusieurs soutiens ont' : 'un soutien a'} été brisé${cuts.length > 1 ? 's' : ''} au dernier moment.`,
      `Les états-majors s'inquiètent : des appuis promis ne sont jamais venus.`,
    ], seed++));
    const dis = orders.filter((o) => o.dislodged);
    for (const o of dis) lines.push(`Retraite forcée pour une unité ${POWER_INFO[o.power].adj}e à ${PROV[provOf((o.order as { loc: string }).loc)].name}.`);
  }

  if (before.season === 'F' && after.season !== 'F') {
    const changes: string[] = [];
    for (const [prov, owner] of Object.entries(after.centers)) {
      const prev = before.centers[prov];
      if (prev !== owner) changes.push(`${PROV[prov].name} passe ${prev ? `de ${name(prev)} ` : ''}à ${name(owner)}`);
    }
    if (changes.length) lines.push(`Bilan de l'année ${before.year} : ${changes.join(' ; ')}.`);
  }

  if (before.phase === 'A') {
    const builds = orders.filter((o) => o.order.type === 'B' && o.result === 'ok');
    const byPower = new Map<Power, number>();
    for (const b of builds) byPower.set(b.power, (byPower.get(b.power) ?? 0) + 1);
    for (const [p, n] of byPower) lines.push(`${name(p)} mobilise ${n} nouvelle${n > 1 ? 's' : ''} unité${n > 1 ? 's' : ''}.`);
    const dis = orders.filter((o) => o.order.type === 'D' && o.result === 'ok');
    if (dis.length) lines.push(`Faute de ravitaillement, ${dis.length} unité${dis.length > 1 ? 's sont démobilisées' : ' est démobilisée'}.`);
  }

  if (after.winner) lines.push(`Édition spéciale : ${name(after.winner)} domine l'Europe !`);
  if (!lines.length) lines.push(pick([
    'Calme relatif sur le continent. Les diplomates, eux, ne chôment pas.',
    'Les armées se jaugent. Les salons bruissent de rumeurs d\'alliances.',
    'Une saison sans éclat militaire, mais les plumes s\'agitent dans les ambassades.',
  ], seed));
  return lines;
}
