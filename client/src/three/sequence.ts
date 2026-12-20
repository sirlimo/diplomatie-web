// Découpe la résolution d'une phase en « scènes » jouées l'une après l'autre :
// chaque scène regroupe les ordres qui se disputent un même territoire (attaques, soutiens, convois, défenseur).
import { POWER_INFO, PROV, RESULT_LABEL, describeOrder, locName, provOf, type PhaseRecord, type Power, type ResolvedOrder } from '@diplo/shared';
import type { Emotion } from '../carton/characters';

/** Conférence de presse après une scène : qui monte à la tribune, et qui parle quand. */
export interface PressTurn { powers: Power[]; ms: number }
export interface PressPlan {
  cast: Power[];
  turns: PressTurn[];
  /** petite phrase de chacun (dite par les bots, soufflée aux joueurs) */
  lines: Partial<Record<Power, string>>;
  emotions: Partial<Record<Power, Emotion>>;
}
export interface PressOpts { on: boolean; humans: Power[] }

export interface SeqScene {
  press?: PressPlan;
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

export function buildScenes(record: PhaseRecord, center: (prov: string) => [number, number], press?: PressOpts): SeqScene[] {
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
      // conférence de presse seulement quand c'est intéressant : un centre en jeu, ou plusieurs pays qui se disputent la case
      const worth = powers.size > 1 || !!PROV[k]?.sc || os.some((o) => o.dislodged);
      scenes.push({ title, lines: os.map(line), orders: os, provs: [...provs], press: press?.on && worth ? pressPlan(record, k, os, press) : undefined });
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

// ---------- conférence de presse ----------
type Role = 'prend' | 'chasse' | 'gagne' | 'avance' | 'perdCentre' | 'deloge' | 'rebond' | 'tient' | 'soutien';
const PHRASES: Record<Role, string[]> = {
  prend: ['{lieu} est à nous ! Merci pour l’accueil.', 'Nous ne faisons que passer… pour toujours.', 'Libérée ! Enfin, disons… occupée.', 'On garde les clés, c’est plus simple.', 'Nous apportons la civilisation. Et des canons.'],
  chasse: ['Ils sont partis sans laisser d’adresse.', 'Place nette ! {lieu} est libre. Au suivant.', 'Il ne fallait pas se garer là.', 'Une expulsion tout à fait cordiale.'],
  gagne: ['Que le meilleur gagne. C’est-à-dire nous.', 'Victoire ! J’avais tout prévu, évidemment.', 'Ils ont reculé. Nous, jamais.'],
  avance: ['Belle journée pour une promenade. Direction {lieu} !', 'Nos troupes avancent, comme prévu.', 'Rien à signaler, juste du tourisme armé.', 'Un petit pas pour l’armée, un grand pas pour l’empire.', '{lieu} ? Il paraît que la vue est jolie, on s’installe.'],
  perdCentre: ['C’est un malentendu, {lieu} était un prêt !', 'Je proteste vigoureusement. Par écrit.', 'Profitez-en, ce ne sera pas long.', 'Trahison ! J’appelle mon ambassadeur.', '{lieu} ? On n’y tenait pas tant que ça.'],
  deloge: ['Repli stratégique. Très stratégique.', 'Nous reviendrons. Avec des renforts.', 'On m’avait promis la paix ! Menteurs !', 'Je ne commenterai pas. Si : c’est scandaleux.'],
  rebond: ['Nous voulions juste vérifier que la porte était fermée.', 'Bon. On réessaiera au printemps.', 'C’était un exercice. Un simple exercice.', 'Après vous. Non, après vous !'],
  tient: ['Personne ne passe. Personne !', 'Vous avez frappé ? Non ? Tant mieux.', 'On ne bouge pas d’ici. Le thé est servi.', '{lieu} tiendra. Comme toujours.'],
  soutien: ['Nous apportons notre soutien total. Moral, surtout.', 'Un coup de main entre amis, rien de plus.', 'Nous étions là par hasard. Avec un régiment.', 'Notre soutien est sincère. Pour l’instant.'],
};
const EMO: Record<Role, Emotion> = {
  prend: 'rire', chasse: 'joie', gagne: 'joie', avance: 'joie', perdCentre: 'colere', deloge: 'tristesse', rebond: 'mefiance', tient: 'joie', soutien: 'neutre',
};
const strHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Qui parle après une scène : le perdant puis le vainqueur quand un centre ou une case change de mains ;
 *  tout le monde à la fois dans une bataille indécise ; un seul quand il avance tranquillement.
 *  Les durées ne dépendent que de la phase et des sièges : tous les écrans restent en phase. */
function pressPlan(record: PhaseRecord, k: string, os: ResolvedOrder[], opts: PressOpts): PressPlan {
  const attackers = os.filter((o) => o.order.type === 'M');
  const won = attackers.find((o) => o.result === 'ok');
  const owner = PROV[k]?.sc ? record.state.centers[k] : undefined;
  const capture = !!won && !!owner && owner !== won.power;
  const losers = [...new Set([...os.filter((o) => o.dislodged).map((o) => o.power), ...(capture ? [owner!] : [])])].filter((p) => p !== won?.power);
  const powers = [...new Set(os.map((o) => o.power))];
  const cast = [...new Set([...losers, ...powers])];
  const role = (p: Power): Role => {
    if (won && p === won.power) return capture ? 'prend' : losers.length ? 'chasse' : attackers.length > 1 || powers.length > 1 ? 'gagne' : 'avance';
    if (losers.includes(p)) return capture && owner === p ? 'perdCentre' : 'deloge';
    const mine = os.filter((o) => o.power === p);
    if (mine.some((o) => o.order.type === 'M')) return 'rebond';
    if (mine.some((o) => o.order.type !== 'S' && locOf(o) === k)) return 'tient';
    return 'soutien';
  };
  const lines: PressPlan['lines'] = {}, emotions: PressPlan['emotions'] = {};
  for (const p of cast) {
    const r = role(p), pool = PHRASES[r];
    lines[p] = pool[strHash(`${record.name}|${k}|${p}`) % pool.length].replace('{lieu}', locName(k));
    emotions[p] = EMO[r];
  }
  const ms = (ps: Power[], base: number) => base + (ps.some((p) => opts.humans.includes(p)) ? 1500 : 0);
  let turns: PressTurn[];
  if (losers.length && won) turns = [{ powers: losers, ms: ms(losers, 3200) }, { powers: [won.power], ms: ms([won.power], 3000) }];
  else if (cast.length > 1) turns = [{ powers: cast, ms: ms(cast, 3600) }];
  else turns = [{ powers: cast, ms: ms(cast, 2600) }];
  return { cast, turns, lines, emotions };
}

/** Durée totale de la conférence de presse d'une scène (ms). */
export const pressMs = (sc: SeqScene) => (sc.press ? sc.press.turns.reduce((a, t) => a + t.ms, 0) + 300 : 0);
