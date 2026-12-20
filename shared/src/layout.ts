// Mise en page de chaque territoire sur la carte : où poser le pion, le drapeau du centre,
// le monument et le nom (incliné selon la forme du territoire), sans qu'ils se chevauchent.
import layoutData from './data/layout.json';
import { MAP, fleetPos, PALACE_XZ, provinceAt, type Ring } from './geo';
import { FLEET_ADJ, PROV, PROVINCES, provOf } from './map';

export interface LabelSpot {
  /** Centre du texte (monde x, z). */
  x: number; z: number;
  /** Angle de la ligne de base, en radians (0 = horizontal, positif = monte vers la droite à l'écran). */
  angle: number;
  /** Taille du texte : hauteur d'un em, en unités monde. */
  size: number;
  /** Une ou deux lignes. */
  lines: string[];
}

export interface ProvLayout {
  /** Emplacement du pion (armée, ou flotte en mer). */
  unit: [number, number];
  /** Drapeau du centre de ravitaillement. */
  flag: [number, number];
  /** Monument. */
  landmark: [number, number];
  label: LabelSpot;
}

/** Encombrement (rayon monde) des objets dans la vue Ordres. */
export const LAYOUT_R = { unit: 0.48, flag: 0.26, landmark: 0.45, palace: 0.55 };

/** Largeur estimée d'un texte en em (police à empattements, capitales espacées pour la terre). */
export function textEm(text: string, sea: boolean): number {
  let w = 0;
  for (const ch of text) {
    if (ch === ' ') w += 0.32;
    else if (ch === '-' || ch === "'" || ch === '’') w += 0.38;
    else if (sea) w += /[A-ZÉ]/.test(ch) ? 0.68 : 0.5;
    else w += /[MW]/i.test(ch) ? 0.98 : /[IJ]/i.test(ch) ? 0.46 : 0.78;
    w += sea ? 0.06 : 0.14; // espacement des lettres
  }
  return w;
}

type Pt = [number, number];

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segDist(px: number, py: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - a[0]) * dx + (py - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}

/** Géométrie d'un territoire : test d'appartenance et distance au bord (coordonnées monde x, z). */
class Shape {
  rings: Ring[] = [];
  polys: Ring[][];
  box = [Infinity, Infinity, -Infinity, -Infinity];
  constructor(id: string) {
    this.polys = MAP.provinces[id].polys;
    for (const poly of this.polys) for (const r of poly) {
      this.rings.push(r);
      for (const [x, y] of r) {
        this.box[0] = Math.min(this.box[0], x); this.box[1] = Math.min(this.box[1], -y);
        this.box[2] = Math.max(this.box[2], x); this.box[3] = Math.max(this.box[3], -y);
      }
    }
  }
  inside(x: number, z: number): boolean {
    const y = -z;
    return this.polys.some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h)));
  }
  edgeDist(x: number, z: number): number {
    const y = -z;
    let d = Infinity;
    for (const r of this.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) d = Math.min(d, segDist(x, y, r[j], r[i]));
    return d;
  }
}

interface Disc { x: number; z: number; r: number }
const discHit = (x: number, z: number, r: number, ds: Disc[]) => ds.reduce((m, d) => Math.max(m, d.r + r - Math.hypot(d.x - x, d.z - z)), 0);

/** Points d'un rectangle orienté (pour tester qu'un nom tient dans la case). */
function rectPts(cx: number, cz: number, ang: number, w: number, h: number): Pt[] {
  const c = Math.cos(ang), s = Math.sin(ang);
  const out: Pt[] = [];
  const nx = Math.max(2, Math.ceil(w / 0.18)), nz = 2;
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const u = (i / nx - 0.5) * w, v = (j / nz - 0.5) * h;
    // à l'écran (nord en haut), x vers la droite et z vers le bas : un angle positif fait monter le texte
    out.push([cx + u * c + v * s, cz - u * s + v * c]);
  }
  return out;
}

function splitTwo(name: string): string[] | null {
  const words = name.split(' ');
  if (words.length < 2) return null;
  let best: string[] | null = null, bestD = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const d = Math.abs(a.length - b.length);
    if (d < bestD) { bestD = d; best = [a, b]; }
  }
  return best;
}

/** Calcule la mise en page d'un territoire (quelques dixièmes de seconde : le résultat est
 *  précalculé dans data/layout.json par `npx tsx tools/build-layout.ts`). */
export function computeLayout(id: string): ProvLayout {
  const p = PROV[id];
  const sea = p.type === 'sea';
  const sh = new Shape(id);
  const [x0, z0, x1, z1] = sh.box;
  const step = Math.max(0.06, Math.min(0.14, Math.sqrt(((x1 - x0) * (z1 - z0)) / 1500)));
  const samples: { x: number; z: number; c: number }[] = [];
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
  const grid = new Float32Array(nx * nz).fill(-1);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + i * step, z = z0 + j * step;
    if (sh.inside(x, z)) { const c = sh.edgeDist(x, z); grid[i * nz + j] = c; samples.push({ x, z, c }); }
  }
  /** Marge (approchée, par la grille) d'un point : positive à l'intérieur de la case. */
  const clear = (x: number, z: number) => {
    const i = Math.round((x - x0) / step), j = Math.round((z - z0) / step);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return -1;
    return grid[i * nz + j];
  };
  if (!samples.length) {
    const [cx, cy] = MAP.provinces[id].center;
    samples.push({ x: cx, z: -cy, c: 0.3 });
  }
  // Axe principal (ACP) : donne l'inclinaison du nom.
  let mx = 0, mz = 0;
  for (const s of samples) { mx += s.x; mz += s.z; }
  mx /= samples.length; mz /= samples.length;
  let sxx = 0, szz = 0, sxz = 0;
  for (const s of samples) { sxx += (s.x - mx) ** 2; szz += (s.z - mz) ** 2; sxz += (s.x - mx) * (s.z - mz); }
  const theta = 0.5 * Math.atan2(2 * sxz, sxx - szz); // angle de l'axe dans le plan (x, z)
  const tr = sxx + szz, det = sxx * szz - sxz * sxz;
  const l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = Math.max(1e-6, tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - det)));
  const elong = Math.sqrt(l1 / l2);
  // angle à l'écran : z vers le bas, donc on inverse ; ramené dans ]-90°, 90°] puis borné pour rester lisible
  let ang = -theta;
  if (ang > Math.PI / 2) ang -= Math.PI;
  if (ang <= -Math.PI / 2) ang += Math.PI;
  const lim = (55 * Math.PI) / 180;
  ang = Math.max(-lim, Math.min(lim, ang)) * Math.min(1, Math.max(0, (elong - 1.12) / 0.6));

  const near = (x: number, z: number) => Math.hypot(x - mx, z - mz);
  const obstacles: Disc[] = [];
  const isCap = Object.entries(PALACE_XZ).filter(([, xz]) => sh.inside(xz[0], xz[1]));
  for (const [, [px, pz]] of isCap) obstacles.push({ x: px, z: pz, r: LAYOUT_R.palace });

  // 1) Pion : bien à l'intérieur, proche du centre, loin du palais.
  const pick = (r: number, ds: Disc[], wantNear: number, extra?: (x: number, z: number) => number) => {
    let best = samples[0], bestS = -Infinity;
    for (const s of samples) {
      if (s.c < 0.06 && samples.length > 4) continue; // pas sur le trait de frontière
      const score = Math.min(s.c, r + 0.25) * 3 - discHit(s.x, s.z, r, ds) * 6 - near(s.x, s.z) * wantNear + (extra ? extra(s.x, s.z) : 0);
      if (score > bestS) { bestS = score; best = s; }
    }
    return best;
  };
  // Côte simple : armées et flottes partagent un même emplacement, près de la mer.
  const coasts = Object.keys(MAP.coasts).filter((c) => c.startsWith(id + '/'));
  let seaBonus: ((x: number, z: number) => number) | undefined;
  if (p.type === 'coast' && !coasts.length) {
    const seas = new Set([...(FLEET_ADJ.get(id) ?? [])].map(provOf).filter((q) => PROV[q]?.type === 'sea'));
    seaBonus = (x, z) => {
      const c = clear(x, z);
      if (c > 1.4) return 0;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const q = provinceAt(x + Math.cos(a) * (c + 0.12), z + Math.sin(a) * (c + 0.12));
        if (q && seas.has(q)) return 1.2;
      }
      return 0;
    };
  }
  const u = pick(LAYOUT_R.unit, obstacles, 0.35, seaBonus);
  const unit: Pt = [u.x, u.z];
  const pieces: Disc[] = [{ x: unit[0], z: unit[1], r: LAYOUT_R.unit }];
  // flottes des côtes multiples (Espagne, Saint-Pétersbourg, Bulgarie) : à éviter aussi
  for (const l of coasts) { const f = fleetPos(l); pieces.push({ x: f[0], z: f[2], r: LAYOUT_R.unit * 0.9 }); }

  // le monument de la capitale est posé à l'emplacement du palais dans la vue Ordres
  const labelAvoid: Disc[] = [...pieces, ...obstacles.map((o) => ({ ...o, r: LAYOUT_R.landmark }))];
  // 2) Nom : la plus grande taille qui tient dans la case sans toucher les pions.
  const one = [p.name.toUpperCase()];
  const seaName = [p.name];
  const variants: string[][] = sea ? [seaName, ...(splitTwo(p.name) ? [splitTwo(p.name)!] : [])] : [one, ...(splitTwo(p.name.toUpperCase()) ? [splitTwo(p.name.toUpperCase())!] : [])];
  const maxSize = sea ? 0.5 : 0.36, minSize = sea ? 0.2 : 0.16;
  let label: LabelSpot | null = null;
  let bestScore = -Infinity;
  const cands = samples.filter((_, i) => i % Math.max(1, Math.floor(samples.length / 300)) === 0);
  for (const lines of variants) {
    const em = Math.max(...lines.map((l) => textEm(l, sea)));
    for (let size = maxSize; size >= minSize - 1e-9; size -= 0.02) {
      const w = em * size, h = size * (lines.length === 2 ? 2.1 : 1.05);
      for (const s of cands) {
        for (const da of [0, 0.15, -0.15]) {
          const a = ang + da;
          const pts = rectPts(s.x, s.z, a, w, h);
          let out = 0, hit = 0;
          for (const [qx, qz] of pts) {
            const c = clear(qx, qz);
            if (c < 0.04) out += Math.min(1, 0.04 - c);
            hit += discHit(qx, qz, 0, labelAvoid);
          }
          out /= pts.length; hit /= pts.length;
          const score = size * 12 - near(s.x, s.z) * 0.2 - Math.abs(da) * 2 - (lines.length - 1) * 0.5 - out * 60 - hit * 60;
          if (score > bestScore) { bestScore = score; label = { x: s.x, z: s.z, angle: a, size, lines }; }
        }
      }
    }
  }
  if (!label) label = { x: unit[0], z: unit[1] + LAYOUT_R.unit + 0.12, angle: 0, size: minSize, lines: sea ? seaName : one };
  const L = label;
  const lw = Math.max(...L.lines.map((l) => textEm(l, sea))) * L.size + 0.1, lh = L.size * (L.lines.length === 2 ? 2.1 : 1.05) + 0.1;
  const labelPen = (x: number, z: number, r: number) => {
    // distance au rectangle du nom (dans son repère)
    const c = Math.cos(L.angle), s = Math.sin(L.angle);
    const dx = x - L.x, dz = z - L.z;
    const uu = dx * c - dz * s, vv = dx * s + dz * c;
    const ex = Math.max(0, Math.abs(uu) - lw / 2), ez = Math.max(0, Math.abs(vv) - lh / 2);
    return Math.max(0, r - Math.hypot(ex, ez));
  };

  // 3) Drapeau, puis 4) monument : hors du nom et des pions, près du pion.
  const nearUnit = (x: number, z: number) => -Math.hypot(x - unit[0], z - unit[1]) * 0.3;
  const f = pick(LAYOUT_R.flag, [...pieces, ...obstacles], 0.5, (x, z) => nearUnit(x, z) + Math.min(clear(x, z), 0.45) * 2 - labelPen(x, z, LAYOUT_R.flag) * 6);
  const flag: Pt = [f.x, f.z];
  const lm = pick(LAYOUT_R.landmark, [...pieces, ...obstacles, { x: flag[0], z: flag[1], r: LAYOUT_R.flag }], 0.1, (x, z) => -labelPen(x, z, LAYOUT_R.landmark) * 6);
  return { unit, flag, landmark: [lm.x, lm.z], label };
}

const DATA = layoutData as unknown as Record<string, ProvLayout>;
const cache = new Map<string, ProvLayout>();
/** Mise en page d'un territoire (précalculée, sinon calculée une fois). */
export function layoutOf(id: string): ProvLayout {
  let l = DATA[id] ?? cache.get(id);
  if (!l) { l = computeLayout(id); cache.set(id, l); }
  return l;
}

/** Toutes les mises en page (pour les tests ou un précalcul). */
export const allLayouts = () => Object.fromEntries(PROVINCES.map((p) => [p.id, layoutOf(p.id)]));
