import { describe, expect, it } from 'vitest';
import { OPENINGS, POWERS, adjudicateMovement, initialState, openingOrders, provOf } from '../src';

describe('ouvertures', () => {
  it('donnent un ordre légal à chaque unité de départ, et réussissent seules', () => {
    const s = initialState();
    for (const power of POWERS) {
      const mine = s.units.filter((u) => u.power === power).map((u) => provOf(u.loc)).sort();
      expect(OPENINGS[power].length, power).toBeGreaterThanOrEqual(3);
      for (const op of OPENINGS[power]) {
        const orders = openingOrders(op);
        expect(orders.map((o) => provOf((o as { loc: string }).loc)).sort(), op.id).toEqual(mine);
        const r = adjudicateMovement(s, { [power]: orders });
        for (const o of r.orders) {
          const to = (o.order as { to?: string }).to;
          const occupied = o.order.type === 'M' && !!to && s.units.some((u) => provOf(u.loc) === provOf(to));
          // un rebond n'est admis que contre une unité déjà en place (ex. Hérisson sur Venise)
          expect(o.result, `${op.id} ${JSON.stringify(o.order)}`).toBe(occupied && o.result === 'bounce' ? 'bounce' : 'ok');
        }
      }
    }
  });
});
