import { locName, PROV, provOf, type UnitType } from './map';
import type { Order, OrderResult } from './types';

/**
 * Lit un ordre en notation courte : "A par - bur", "F nth C A lon - nwy",
 * "A mun S A par - bur", "A mun S A bur", "A par H", "A lon - nwy via",
 * "A par R bur", "A par D", "B F stp/nc", "W".
 */
export function parseOrder(text: string): { unit?: UnitType; order: Order } {
  const t = text.trim().toLowerCase().split(/\s+/);
  if (t[0] === 'w') return { order: { type: 'W' } };
  if (t[0] === 'b') return { unit: t[1].toUpperCase() as UnitType, order: { type: 'B', loc: t[2], unit: t[1].toUpperCase() as UnitType } };
  const unit = t[0].toUpperCase() as UnitType;
  const loc = t[1];
  const op = t[2];
  if (!op || op === 'h') return { unit, order: { type: 'H', loc } };
  if (op === '-') return { unit, order: { type: 'M', loc, to: t[3], viaConvoy: t[4] === 'via' || undefined } };
  if (op === 's') {
    const target = t[4];
    if (t[5] === '-') return { unit, order: { type: 'S', loc, target, to: t[6] } };
    return { unit, order: { type: 'S', loc, target } };
  }
  if (op === 'c') return { unit, order: { type: 'C', loc, from: t[4], to: t[6] } };
  if (op === 'r') return { unit, order: { type: 'R', loc, to: t[3] } };
  if (op === 'd') return { unit, order: { type: 'D', loc } };
  throw new Error(`Ordre illisible : ${text}`);
}

const U = (t: UnitType) => (t === 'A' ? 'Armée' : 'Flotte');

/** Ordre lisible en français. */
export function describeOrder(o: Order, unitType: UnitType = 'A'): string {
  switch (o.type) {
    case 'H': return `${U(unitType)} ${locName(o.loc)} tient`;
    case 'M': return `${U(unitType)} ${locName(o.loc)} → ${locName(o.to)}${o.viaConvoy ? ' (par convoi)' : ''}`;
    case 'S': return o.to
      ? `${U(unitType)} ${locName(o.loc)} soutient ${PROV[provOf(o.target)]?.name} → ${PROV[provOf(o.to)]?.name}`
      : `${U(unitType)} ${locName(o.loc)} soutient ${PROV[provOf(o.target)]?.name}`;
    case 'C': return `Flotte ${locName(o.loc)} convoie ${PROV[o.from]?.name} → ${PROV[o.to]?.name}`;
    case 'R': return `${U(unitType)} ${locName(o.loc)} se retire en ${locName(o.to)}`;
    case 'D': return `${U(unitType)} ${locName(o.loc)} est dissoute`;
    case 'B': return `Construire ${U(o.unit).toLowerCase()} en ${locName(o.loc)}`;
    case 'W': return 'Renoncer à une construction';
  }
}

export const RESULT_LABEL: Record<OrderResult, string> = {
  ok: 'réussi',
  bounce: 'bloqué',
  cut: 'coupé',
  void: 'sans effet',
  invalid: 'illégal',
  dislodged: 'délogée',
  disrupted: 'convoi rompu',
  disbanded: 'dissoute',
};
