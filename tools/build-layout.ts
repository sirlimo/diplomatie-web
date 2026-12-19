// Précalcule la mise en page des territoires (pions, drapeaux, monuments, noms) :
//   npx tsx tools/build-layout.ts
// À relancer après chaque régénération de la carte (shared/src/data/map.json).
import { writeFileSync } from 'fs';
import { PROVINCES } from '../shared/src/map';
import { computeLayout } from '../shared/src/layout';

const r = (v: number) => Math.round(v * 1000) / 1000;
const out: Record<string, unknown> = {};
for (const p of PROVINCES) {
  const l = computeLayout(p.id);
  out[p.id] = {
    unit: l.unit.map(r), flag: l.flag.map(r), landmark: l.landmark.map(r),
    label: { ...l.label, x: r(l.label.x), z: r(l.label.z), angle: r(l.label.angle), size: r(l.label.size) },
  };
}
writeFileSync(new URL('../shared/src/data/layout.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`${PROVINCES.length} territoires`);
