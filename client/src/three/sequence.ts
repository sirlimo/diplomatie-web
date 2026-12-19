// Découpe la résolution d'une phase en « scènes » jouées l'une après l'autre :
// chaque scène regroupe les ordres qui se disputent un même territoire (attaques, soutiens, convois, défenseur).
import { POWER_INFO, RESULT_LABEL, describeOrder, locName, provOf, type PhaseRecord, type Power, type ResolvedOrder } from '@diplo/shared';

export interface SeqScene {
  title: string;
  lines: { power: Power; text: string; ok: boolean }[];
  orders: ResolvedOrder[];
  /** Territoires à cadrer (unités, destinations). */
  provs: string[];
}

const keyOf = (o: ResolvedOrder): string | null => {
  const x = o.order;
  if (x.type === 'M' || x.type === 'R') return provOf(x.to);
  if (x.type === 'S') return provOf(x.to ?? x.target);
  if (x.type === 'C') return provOf(x.to);
  if (x.type === 'H' || x.type === 'D' || x.type === 'B') return provOf(x.loc);
  return null;
};
const locOf = (o: ResolvedOrder) => ('loc' in o.order ? provOf(o.order.loc) : '');

function line(o: ResolvedOrder) {
  return {
    power: o.power,
    text: `${POWER_INFO[o.power].name} · ${describeOrder(o.order, o.unitType)}${o.result !== 'ok' ? ` (${RESULT_LABEL[o.result]})` : ''}${o.dislodged ? ' · délogée' : ''}`,
    ok: o.result === 'ok',
  };
}

export function buildScenes(record: PhaseRecord, center: (prov: string) => [number, number]): SeqScene[] {
  const phase = record.state.phase;
  const orders = record.orders.filter((o) => o.order.type !== 'W');
  const scenes: SeqScene[] = [];
  if (phase === 'M') {
    const contested = new Set(orders.filter((o) => o.order.type === 'M').map((o) => provOf((o.order as { to: string }).to)));
    const groups = new Map<string, ResolvedOrder[]>();
    for (const o of orders) {
      let k = keyOf(o);
      // le défenseur (tient, soutient ou convoie depuis la case attaquée) rejoint la scène de sa case
      if (o.order.type !== 'M' && contested.has(locOf(o)) && !(k && contested.has(k) && k !== locOf(o))) k = locOf(o);
      if (!k || !contested.has(k)) continue;
      groups.set(k, [...(groups.get(k) ?? []), o]);
    }
    for (const [k, os] of groups) {
      const powers = new Set(os.map((o) => o.power));
      const attackers = os.filter((o) => o.order.type === 'M');
      const won = attackers.find((o) => o.result === 'ok');
      const title = attackers.length > 1 || powers.size > 1
        ? `Bataille pour ${locName(k)}${won ? ` : ${POWER_INFO[won.power].name} l'emporte` : ' : personne ne passe'}`
        : won ? `${POWER_INFO[won.power].name} entre en ${locName(k)}` : `Avancée bloquée vers ${locName(k)}`;
      const provs = new Set<string>([k]);
      for (const o of os) { provs.add(locOf(o)); if (o.order.type === 'C') provs.add(provOf(o.order.from)); }
      scenes.push({ title, lines: os.map(line), orders: os, provs: [...provs] });
    }
  } else {
    // retraites et ajustements : une scène par puissance
    const byPower = new Map<Power, ResolvedOrder[]>();
    for (const o of orders) byPower.set(o.power, [...(byPower.get(o.power) ?? []), o]);
    for (const [p, os] of byPower) {
      const title = phase === 'R' ? `Retraites · ${POWER_INFO[p].name}` : `Ajustements · ${POWER_INFO[p].name}`;
      const provs = new Set<string>();
      for (const o of os) { provs.add(locOf(o)); const k = keyOf(o); if (k) provs.add(k); }
      scenes.push({ title, lines: os.map(line), orders: os, provs: [...provs].filter(Boolean) });
    }
  }
  // d'ouest en est, pour un survol fluide
  const cx = (s: SeqScene) => s.provs.reduce((a, p) => a + center(p)[0], 0) / Math.max(1, s.provs.length);
  return scenes.sort((a, b) => cx(a) - cx(b));
}
