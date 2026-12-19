// Carte standard de Diplomatie (Europe 1901) : territoires, centres, côtes et adjacences.

export type Power = 'AUS' | 'ENG' | 'FRA' | 'GER' | 'ITA' | 'RUS' | 'TUR';
export const POWERS: Power[] = ['AUS', 'ENG', 'FRA', 'GER', 'ITA', 'RUS', 'TUR'];

export const POWER_INFO: Record<Power, { name: string; adj: string; color: string }> = {
  AUS: { name: 'Autriche-Hongrie', adj: 'autrichien', color: '#ff1e3c' },
  ENG: { name: 'Angleterre', adj: 'anglais', color: '#9b30ff' },
  FRA: { name: 'France', adj: 'français', color: '#1565ff' },
  GER: { name: 'Allemagne', adj: 'allemand', color: '#ff7b00' },
  ITA: { name: 'Italie', adj: 'italien', color: '#00c83c' },
  RUS: { name: 'Russie', adj: 'russe', color: '#00d2e6' },
  TUR: { name: 'Turquie', adj: 'turc', color: '#ffd400' },
};

export type ProvType = 'land' | 'coast' | 'sea';

export interface Province {
  id: string;
  name: string;
  type: ProvType;
  sc: boolean;
  home?: Power;
  coasts?: string[]; // ex. ['nc','sc'] pour les côtes multiples
}

const P = (id: string, name: string, type: ProvType, sc = false, home?: Power, coasts?: string[]): Province =>
  ({ id, name, type, sc, home, coasts });

export const PROVINCES: Province[] = [
  // Terres intérieures
  P('boh', 'Bohême', 'land'),
  P('bud', 'Budapest', 'land', true, 'AUS'),
  P('bur', 'Bourgogne', 'land'),
  P('gal', 'Galicie', 'land'),
  P('mos', 'Moscou', 'land', true, 'RUS'),
  P('mun', 'Munich', 'land', true, 'GER'),
  P('par', 'Paris', 'land', true, 'FRA'),
  P('ruh', 'Ruhr', 'land'),
  P('ser', 'Serbie', 'land', true),
  P('sil', 'Silésie', 'land'),
  P('tyr', 'Tyrol', 'land'),
  P('ukr', 'Ukraine', 'land'),
  P('vie', 'Vienne', 'land', true, 'AUS'),
  P('war', 'Varsovie', 'land', true, 'RUS'),
  // Terres côtières
  P('alb', 'Albanie', 'coast'),
  P('ank', 'Ankara', 'coast', true, 'TUR'),
  P('apu', 'Apulie', 'coast'),
  P('arm', 'Arménie', 'coast'),
  P('bel', 'Belgique', 'coast', true),
  P('ber', 'Berlin', 'coast', true, 'GER'),
  P('bre', 'Brest', 'coast', true, 'FRA'),
  P('bul', 'Bulgarie', 'coast', true, undefined, ['ec', 'sc']),
  P('cly', 'Clyde', 'coast'),
  P('con', 'Constantinople', 'coast', true, 'TUR'),
  P('den', 'Danemark', 'coast', true),
  P('edi', 'Édimbourg', 'coast', true, 'ENG'),
  P('fin', 'Finlande', 'coast'),
  P('gas', 'Gascogne', 'coast'),
  P('gre', 'Grèce', 'coast', true),
  P('hol', 'Hollande', 'coast', true),
  P('kie', 'Kiel', 'coast', true, 'GER'),
  P('lon', 'Londres', 'coast', true, 'ENG'),
  P('lvn', 'Livonie', 'coast'),
  P('lvp', 'Liverpool', 'coast', true, 'ENG'),
  P('mar', 'Marseille', 'coast', true, 'FRA'),
  P('naf', 'Afrique du Nord', 'coast'),
  P('nap', 'Naples', 'coast', true, 'ITA'),
  P('nwy', 'Norvège', 'coast', true),
  P('pic', 'Picardie', 'coast'),
  P('pie', 'Piémont', 'coast'),
  P('por', 'Portugal', 'coast', true),
  P('pru', 'Prusse', 'coast'),
  P('rom', 'Rome', 'coast', true, 'ITA'),
  P('rum', 'Roumanie', 'coast', true),
  P('sev', 'Sébastopol', 'coast', true, 'RUS'),
  P('smy', 'Smyrne', 'coast', true, 'TUR'),
  P('spa', 'Espagne', 'coast', true, undefined, ['nc', 'sc']),
  P('stp', 'Saint-Pétersbourg', 'coast', true, 'RUS', ['nc', 'sc']),
  P('swe', 'Suède', 'coast', true),
  P('syr', 'Syrie', 'coast'),
  P('tri', 'Trieste', 'coast', true, 'AUS'),
  P('tun', 'Tunis', 'coast', true),
  P('tus', 'Toscane', 'coast'),
  P('ven', 'Venise', 'coast', true, 'ITA'),
  P('wal', 'Pays de Galles', 'coast'),
  P('yor', 'Yorkshire', 'coast'),
  // Mers
  P('adr', 'Mer Adriatique', 'sea'),
  P('aeg', 'Mer Égée', 'sea'),
  P('bal', 'Mer Baltique', 'sea'),
  P('bar', 'Mer de Barents', 'sea'),
  P('bla', 'Mer Noire', 'sea'),
  P('bot', 'Golfe de Botnie', 'sea'),
  P('eas', 'Méditerranée orientale', 'sea'),
  P('eng', 'Manche', 'sea'),
  P('hel', 'Baie d\'Héligoland', 'sea'),
  P('ion', 'Mer Ionienne', 'sea'),
  P('iri', 'Mer d\'Irlande', 'sea'),
  P('lyo', 'Golfe du Lion', 'sea'),
  P('mao', 'Atlantique moyen', 'sea'),
  P('nao', 'Atlantique Nord', 'sea'),
  P('nth', 'Mer du Nord', 'sea'),
  P('nwg', 'Mer de Norvège', 'sea'),
  P('ska', 'Skagerrak', 'sea'),
  P('tys', 'Mer Tyrrhénienne', 'sea'),
  P('wes', 'Méditerranée occidentale', 'sea'),
];

export const PROV: Record<string, Province> = Object.fromEntries(PROVINCES.map((p) => [p.id, p]));

// Adjacences des armées (entre territoires terrestres)
const ARMY_EDGES = `
alb-tri alb-ser alb-gre ank-con ank-smy ank-arm apu-ven apu-rom apu-nap arm-smy arm-syr arm-sev
bel-pic bel-bur bel-ruh bel-hol ber-kie ber-mun ber-sil ber-pru boh-mun boh-sil boh-gal boh-vie boh-tyr
bre-pic bre-par bre-gas bud-vie bud-gal bud-rum bud-ser bud-tri bul-con bul-gre bul-ser bul-rum
bur-par bur-pic bur-ruh bur-mun bur-mar bur-gas cly-edi cly-lvp con-smy den-kie den-swe edi-lvp edi-yor
fin-swe fin-nwy fin-stp gal-war gal-ukr gal-rum gal-vie gal-sil gas-par gas-mar gas-spa gre-ser
hol-ruh hol-kie kie-ruh kie-mun lon-yor lon-wal lvn-pru lvn-war lvn-mos lvn-stp lvp-yor lvp-wal
mar-spa mar-pie mos-stp mos-war mos-ukr mos-sev mun-ruh mun-sil mun-tyr naf-tun nap-rom nwy-swe nwy-stp
par-pic pie-tyr pie-ven pie-tus por-spa pru-sil pru-war rom-tus rom-ven rum-ukr rum-sev rum-ser
sev-ukr sil-war smy-syr tri-ven tri-tyr tri-vie tri-ser tus-ven tyr-vie tyr-ven ukr-war wal-yor
`;

// Adjacences des flottes (mers et côtes, avec côtes précises)
const FLEET_EDGES = `
adr-ven adr-tri adr-alb adr-apu adr-ion
aeg-gre aeg-bul/sc aeg-con aeg-smy aeg-eas aeg-ion
bal-swe bal-bot bal-lvn bal-pru bal-ber bal-kie bal-den
bar-nwg bar-nwy bar-stp/nc
bla-bul/ec bla-rum bla-sev bla-arm bla-ank bla-con
bot-swe bot-fin bot-stp/sc bot-lvn
eas-smy eas-syr eas-ion
eng-iri eng-wal eng-lon eng-nth eng-bel eng-pic eng-bre eng-mao
hel-nth hel-den hel-kie hel-hol
ion-tun ion-tys ion-nap ion-apu ion-alb ion-gre
iri-nao iri-lvp iri-wal iri-mao
lyo-spa/sc lyo-mar lyo-pie lyo-tus lyo-tys lyo-wes
mao-nao mao-bre mao-gas mao-spa/nc mao-por mao-spa/sc mao-wes mao-naf
nao-nwg nao-cly nao-lvp
nth-nwg nth-edi nth-yor nth-lon nth-bel nth-hol nth-den nth-ska nth-nwy
nwg-nwy nwg-edi nwg-cly
ska-nwy ska-swe ska-den
tys-tus tys-rom tys-nap tys-tun tys-wes
wes-spa/sc wes-tun wes-naf
alb-tri alb-gre ank-con ank-arm apu-ven apu-nap arm-sev bel-pic bel-hol ber-kie ber-pru bre-pic bre-gas
bul/ec-con bul/ec-rum bul/sc-con bul/sc-gre cly-edi cly-lvp con-smy den-kie den-swe edi-yor
fin-swe fin-stp/sc gas-spa/nc hol-kie lon-yor lon-wal lvn-pru lvn-stp/sc lvp-wal mar-spa/sc mar-pie
naf-tun nap-rom nwy-swe nwy-stp/nc pie-tus por-spa/nc por-spa/sc rom-tus rum-sev smy-syr tri-ven
`;

function parseEdges(src: string): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const e of src.split(/\s+/).filter(Boolean)) {
    const [a, b] = e.split('-');
    if (!m.has(a)) m.set(a, new Set());
    if (!m.has(b)) m.set(b, new Set());
    m.get(a)!.add(b);
    m.get(b)!.add(a);
  }
  return m;
}

export const ARMY_ADJ = parseEdges(ARMY_EDGES);
export const FLEET_ADJ = parseEdges(FLEET_EDGES);

/** 'spa/nc' -> 'spa' */
export const provOf = (loc: string) => loc.split('/')[0];
export const coastOf = (loc: string) => loc.split('/')[1] as string | undefined;

export type UnitType = 'A' | 'F';
export interface Unit {
  type: UnitType;
  power: Power;
  loc: string; // territoire, ou territoire/côte pour une flotte sur côte multiple
}

/** Une unité placée en `loc` peut-elle se déplacer vers `dest` (territoire ou côte précise) ? */
export function canMove(type: UnitType, loc: string, dest: string): boolean {
  if (type === 'A') {
    return ARMY_ADJ.get(provOf(loc))?.has(provOf(dest)) ?? false;
  }
  return FLEET_ADJ.get(loc)?.has(dest) ?? false;
}

/** Destinations (côtes précises incluses) atteignables par une unité. */
export function moveTargets(type: UnitType, loc: string): string[] {
  if (type === 'A') return [...(ARMY_ADJ.get(provOf(loc)) ?? [])];
  return [...(FLEET_ADJ.get(loc) ?? [])];
}

/** L'unité peut-elle atteindre le territoire (n'importe quelle côte) ? Utilisé pour les soutiens. */
export function canReachProvince(type: UnitType, loc: string, prov: string): boolean {
  return moveTargets(type, loc).some((d) => provOf(d) === prov);
}

/** Pour une flotte qui vise un territoire à côtes multiples sans préciser : la côte si elle est unique. */
export function resolveFleetDest(loc: string, dest: string): string | null {
  if (dest.includes('/')) return FLEET_ADJ.get(loc)?.has(dest) ? dest : null;
  const p = PROV[dest];
  if (p?.coasts) {
    const reach = p.coasts.map((c) => `${dest}/${c}`).filter((d) => FLEET_ADJ.get(loc)?.has(d));
    return reach.length === 1 ? reach[0] : null;
  }
  return FLEET_ADJ.get(loc)?.has(dest) ? dest : null;
}

export const HOME_CENTERS: Record<Power, string[]> = {
  AUS: ['vie', 'bud', 'tri'],
  ENG: ['lon', 'edi', 'lvp'],
  FRA: ['par', 'bre', 'mar'],
  GER: ['ber', 'mun', 'kie'],
  ITA: ['rom', 'ven', 'nap'],
  RUS: ['mos', 'war', 'stp', 'sev'],
  TUR: ['con', 'ank', 'smy'],
};

export const STARTING_UNITS: Unit[] = [
  { type: 'A', power: 'AUS', loc: 'vie' }, { type: 'A', power: 'AUS', loc: 'bud' }, { type: 'F', power: 'AUS', loc: 'tri' },
  { type: 'F', power: 'ENG', loc: 'lon' }, { type: 'F', power: 'ENG', loc: 'edi' }, { type: 'A', power: 'ENG', loc: 'lvp' },
  { type: 'F', power: 'FRA', loc: 'bre' }, { type: 'A', power: 'FRA', loc: 'par' }, { type: 'A', power: 'FRA', loc: 'mar' },
  { type: 'F', power: 'GER', loc: 'kie' }, { type: 'A', power: 'GER', loc: 'ber' }, { type: 'A', power: 'GER', loc: 'mun' },
  { type: 'F', power: 'ITA', loc: 'nap' }, { type: 'A', power: 'ITA', loc: 'rom' }, { type: 'A', power: 'ITA', loc: 'ven' },
  { type: 'F', power: 'RUS', loc: 'stp/sc' }, { type: 'A', power: 'RUS', loc: 'mos' }, { type: 'A', power: 'RUS', loc: 'war' }, { type: 'F', power: 'RUS', loc: 'sev' },
  { type: 'F', power: 'TUR', loc: 'ank' }, { type: 'A', power: 'TUR', loc: 'con' }, { type: 'A', power: 'TUR', loc: 'smy' },
];

export const VICTORY_CENTERS = 18;

/** Nom lisible d'un emplacement, côte comprise. */
export function locName(loc: string): string {
  const p = PROV[provOf(loc)];
  const c = coastOf(loc);
  const cn = c === 'nc' ? ' (côte nord)' : c === 'sc' ? ' (côte sud)' : c === 'ec' ? ' (côte est)' : '';
  return (p?.name ?? loc) + cn;
}
