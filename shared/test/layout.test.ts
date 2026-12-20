import { describe, expect, it } from 'vitest';
import { LAYOUT_R, PROVINCES, layoutOf, provinceAt } from '../src';
import data from '../src/data/layout.json';

describe('mise en page des territoires', () => {
  it('est précalculée pour chaque territoire', () => {
    for (const p of PROVINCES) expect(Object.keys(data)).toContain(p.id);
  });
  it('pose pion et drapeau dans leur case, sans chevauchement', () => {
    for (const p of PROVINCES) {
      const l = layoutOf(p.id);
      expect(provinceAt(l.unit[0], l.unit[1]), `${p.id} pion`).toBe(p.id);
      if (!p.sc) continue;
      expect(provinceAt(l.flag[0], l.flag[1]), `${p.id} drapeau`).toBe(p.id);
      const d = Math.hypot(l.flag[0] - l.unit[0], l.flag[1] - l.unit[1]);
      expect(d, `${p.id} drapeau / pion`).toBeGreaterThan(LAYOUT_R.flag + 0.25);
    }
  });
});
