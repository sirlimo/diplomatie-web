import type { Power, Unit, UnitType } from './map';

export type Season = 'S' | 'F' | 'W';
export type PhaseType = 'M' | 'R' | 'A'; // Mouvements, Retraites, Ajustements

export type Order =
  | { type: 'H'; loc: string }
  | { type: 'M'; loc: string; to: string; viaConvoy?: boolean }
  | { type: 'S'; loc: string; target: string; to?: string } // target = territoire de l'unité soutenue, to = sa destination (absent = soutien en tenue)
  | { type: 'C'; loc: string; from: string; to: string }
  | { type: 'R'; loc: string; to: string } // retraite
  | { type: 'D'; loc: string } // dissolution (retraite ou ajustement)
  | { type: 'B'; loc: string; unit: UnitType } // construction
  | { type: 'W' }; // renoncer à une construction

export interface Dislodged {
  unit: Unit;
  attackerFrom: string; // territoire d'où vient l'attaquant (interdit en retraite, sauf si convoyé)
  attackerConvoyed: boolean;
}

export interface GameState {
  year: number;
  season: Season;
  phase: PhaseType;
  units: Unit[];
  centers: Record<string, Power>; // propriétaire de chaque centre
  dislodged: Dislodged[];
  contested: string[]; // territoires laissés vides par un affrontement (interdits en retraite)
  winner?: Power | null;
}

export type OrderResult =
  | 'ok' // réussi
  | 'bounce' // déplacement bloqué
  | 'cut' // soutien coupé
  | 'void' // ordre sans effet (non correspondant)
  | 'invalid' // ordre illégal, remplacé par une tenue
  | 'dislodged' // l'unité a été délogée
  | 'disrupted' // convoi rompu / pas de chemin
  | 'disbanded';

export interface ResolvedOrder {
  power: Power;
  unitType: UnitType;
  order: Order;
  result: OrderResult;
  dislodged?: boolean;
  note?: string;
}

export interface PhaseRecord {
  name: string; // ex. "S1901M"
  state: GameState; // état au début de la phase
  orders: ResolvedOrder[];
  journal?: string[]; // journal d'époque
}

export const phaseName = (s: Pick<GameState, 'season' | 'year' | 'phase'>) => `${s.season}${s.year}${s.phase}`;

export function phaseLabel(s: Pick<GameState, 'season' | 'year' | 'phase'>): string {
  const season = s.season === 'S' ? 'Printemps' : s.season === 'F' ? 'Automne' : 'Hiver';
  const phase = s.phase === 'M' ? 'Mouvements' : s.phase === 'R' ? 'Retraites' : 'Ajustements';
  return `${season} ${s.year} · ${phase}`;
}
