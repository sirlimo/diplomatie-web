// Catalogue des accessoires : de petits cartons découpés, dessinés au stylo comme les personnages,
// qu'on colle par glisser-déposer. Chaque accessoire est décrit dans son propre repère (unités de conception,
// 1 unité = 2 mm), centré sur (0, 0) : c'est ce point qui se pose sous la souris.
import { Pen, type P, ellipse, quad, bumpy, mirror } from './sketch';

export type Cat = 'chapeaux' | 'cheveux' | 'visage' | 'cou' | 'objets' | 'rigolo';
export const CATS: { id: Cat; label: string }[] = [
  { id: 'chapeaux', label: '🎩 Chapeaux' }, { id: 'cheveux', label: '💇 Cheveux' }, { id: 'visage', label: '🥸 Visage' },
  { id: 'cou', label: '🎀 Cou et poitrine' }, { id: 'objets', label: '🪶 Objets' }, { id: 'rigolo', label: '✨ Rigolo' },
];
export interface StickerDef {
  id: string; cat: Cat; name: string;
  /** pièces de la découpe (le carton suit leur contour) */
  polys: P[][];
  /** détails dessinés par-dessus le contour */
  draw?: (pen: Pen) => void;
  /** le dessin s'occupe aussi des contours */
  custom?: boolean;
}

// ---------- formes ----------
const box = (x: number, y: number, w: number, h: number): P[] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
const trap = (y0: number, w0: number, y1: number, w1: number): P[] => [[-w0 / 2, y0], [w0 / 2, y0], [w1 / 2, y1], [-w1 / 2, y1]];
function star(x: number, y: number, r1: number, r2: number, n = 5, rot = Math.PI / 2): P[] {
  const out: P[] = [];
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, r = i % 2 ? r2 : r1; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return out;
}
function heart(x: number, y: number, s: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2;
    out.push([x + s * 16 * Math.sin(t) ** 3 / 16, y + s * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]);
  }
  return out;
}
/** ruban épais le long d'une courbe (pour les objets fins : canne, mèches…) */
function ribbon(pts: P[], w0: number, w1 = w0): P[] {
  const L: P[] = [], R: P[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const w = (w0 + (w1 - w0) * (i / (pts.length - 1))) / 2;
    L.push([p[0] + nx * w, p[1] + ny * w]); R.push([p[0] - nx * w, p[1] - ny * w]);
  });
  return [...L, ...R.reverse()];
}
const sym = (half: P[]): P[] => [...half, ...mirror(half)];
const C = { rouge: '#b3262e', bleu: '#2a4fa0', or: '#c9962b', vert: '#2f7a3a', rose: '#d9637a' };

export const STICKERS: StickerDef[] = [
  // ===== chapeaux =====
  { id: 'haut', cat: 'chapeaux', name: 'Haut-de-forme', polys: [ellipse(0, 0, 112, 16, 30), trap(4, 128, 160, 120)],
    draw: (p) => { const band = trap(6, 128, 34, 127); p.fill(band); p.hatch(band, { gap: 5 }); p.line(band, { closed: true }); p.hatch(trap(30, 128, 160, 120), { clip2: box(48, 90, 40, 200), gap: 8, alpha: 0.5 }); } },
  { id: 'bicorne', cat: 'chapeaux', name: 'Bicorne', polys: [[...quad([-150, 0], [-90, 120], [0, 112], 14), ...quad([0, 112], [90, 120], [150, 0], 14), ...quad([150, 0], [0, 40], [-150, 0], 14)]],
    draw: (p) => { p.hatch([...quad([-150, 0], [-90, 120], [0, 112], 14), ...quad([0, 112], [90, 120], [150, 0], 14), ...quad([150, 0], [0, 40], [-150, 0], 14)], { gap: 9, alpha: 0.45 }); const c = ellipse(70, 60, 22, 22, 20); p.fill(c); p.line(c, { closed: true }); p.line(ellipse(70, 60, 11, 11, 14), { closed: true }); } },
  { id: 'melon', cat: 'chapeaux', name: 'Chapeau melon', polys: [ellipse(0, 6, 104, 16, 30), ellipse(0, 10, 76, 84, 30, 0, Math.PI)],
    draw: (p) => { const b = [...ellipse(0, 10, 76, 20, 14, 0, Math.PI), ...ellipse(0, 28, 76, 8, 14, Math.PI, 0)]; p.hatch(b, { gap: 5 }); p.line(ellipse(0, 26, 74, 10, 16, Math.PI, 0)); p.hatch(ellipse(0, 10, 76, 84, 30, 0, Math.PI), { clip2: box(40, 60, 50, 120), gap: 8, alpha: 0.5 }); } },
  { id: 'couronne', cat: 'chapeaux', name: 'Couronne', polys: [[[-90, 0], [90, 0], [96, 70], [62, 38], [32, 92], [0, 44], [-32, 92], [-62, 38], [-96, 70]]],
    draw: (p) => { p.line([[-88, 22], [88, 22]]); for (const x of [-60, -20, 20, 60]) p.line(ellipse(x, 11, 8, 6, 10), { closed: true, w: 2 }); for (const [x, y] of [[-96, 70], [-32, 92], [32, 92], [96, 70]] as P[]) p.dot(x, y + 6, 7); p.hatch([[-90, 0], [90, 0], [90, 22], [-90, 22]], { gap: 6, alpha: 0.4, color: C.or }); } },
  { id: 'beret', cat: 'chapeaux', name: 'Béret', polys: [ellipse(0, 20, 110, 34, 30), box(18, 60, 8, 22)],
    draw: (p) => { p.line(quad([-100, 8], [0, -6], [100, 12], 10)); p.hatch(ellipse(0, 20, 110, 34, 30), { gap: 10, alpha: 0.35 }); } },
  { id: 'casque', cat: 'chapeaux', name: 'Casque à pointe', polys: [ellipse(0, 0, 86, 90, 30, 0, Math.PI), [[-10, 84], [10, 84], [0, 170]], ellipse(-40, -4, 70, 12, 16, Math.PI * 0.5, Math.PI * 1.1)],
    draw: (p) => { p.hatch(ellipse(0, 0, 86, 90, 30, 0, Math.PI), { gap: 6, alpha: 0.5 }); const pl = ellipse(0, 40, 26, 26, 16); p.fill(pl); p.line(pl, { closed: true }); p.dot(0, 40, 6); p.line([[-86, 10], [86, 10]]); } },
  { id: 'fez', cat: 'chapeaux', name: 'Fez', polys: [trap(0, 130, 110, 100)],
    draw: (p) => { p.hatch(trap(0, 130, 110, 100), { gap: 7, alpha: 0.4, color: C.rouge }); p.line([[0, 110], [30, 90], [44, 30]]); p.line([[38, 30], [44, 0], [50, 30]], { closed: true }); } },
  { id: 'kepi', cat: 'chapeaux', name: 'Képi', polys: [trap(0, 120, 100, 104), [...quad([-60, 6], [-20, -40], [70, -24], 10), [64, 6]]],
    draw: (p) => { for (const y of [30, 60]) p.line([[-58, y], [57, y]], { w: 2 }); p.hatch([...quad([-60, 6], [-20, -40], [70, -24], 10), [64, 6]], { gap: 5 }); p.dot(0, 80, 9); } },
  { id: 'canotier', cat: 'chapeaux', name: 'Canotier', polys: [ellipse(0, 0, 120, 14, 30), box(0, 34, 140, 62)],
    draw: (p) => { const b = box(0, 16, 140, 20); p.fill(b); p.hatch(b, { gap: 5 }); p.line(b, { closed: true }); for (let x = -64; x < 70; x += 16) p.line([[x, 30], [x + 10, 62]], { w: 1.6, passes: 1 }); } },
  { id: 'plumes', cat: 'chapeaux', name: 'Chapeau à plume', polys: [ellipse(0, 0, 130, 22, 30), ellipse(0, 10, 70, 60, 24, 0, Math.PI), ribbon(quad([-30, 30], [-60, 170], [-150, 200], 14), 34, 8)],
    draw: (p) => { const f = quad([-30, 30], [-60, 170], [-150, 200], 14); p.line(f, { w: 2 }); for (let i = 1; i < f.length - 1; i++) p.line([f[i], [f[i][0] - 16, f[i][1] - 10]], { w: 1.6, passes: 1 }); } },
  { id: 'tricorne', cat: 'chapeaux', name: 'Tricorne', polys: [[[-130, 10], ...quad([-130, 10], [-40, 120], [0, 60], 10), ...quad([0, 60], [40, 120], [130, 10], 10), ...quad([130, 10], [0, -30], [-130, 10], 10)]],
    draw: (p) => { p.line(quad([-120, 14], [0, 0], [120, 14], 10), { w: 2 }); p.hatch([[-130, 10], [130, 10], [0, 80]], { gap: 8, alpha: 0.4 }); } },
  { id: 'cowboy', cat: 'chapeaux', name: 'Chapeau de cow-boy', polys: [[...quad([-150, 40], [-120, -10], [0, 0], 12), ...quad([0, 0], [120, -10], [150, 40], 12), ...quad([150, 40], [100, 10], [0, 16], 10), ...quad([0, 16], [-100, 10], [-150, 40], 10)], [[-66, 10], [66, 10], [72, 100], [30, 90], [0, 110], [-30, 90], [-72, 100]]],
    draw: (p) => { const b = trap(12, 136, 34, 138); p.fill(b); p.hatch(b, { gap: 5 }); p.line(b, { closed: true }); p.line(quad([0, 104], [-6, 70], [0, 40], 6), { w: 2 }); } },
  { id: 'bonnet', cat: 'chapeaux', name: 'Bonnet à pompon', polys: [ellipse(0, 20, 92, 90, 28, 0, Math.PI), box(0, 10, 196, 40), bumpy(0, 126, 30, 30, 8, 0.25)],
    draw: (p) => { for (let x = -84; x <= 84; x += 14) p.line([[x, -6], [x, 26]], { w: 1.6, passes: 1 }); p.curls(bumpy(0, 126, 30, 30, 8, 0.25), 16, 6); for (let k = 0; k < 4; k++) p.line(quad([-80, 40 + k * 18], [0, 50 + k * 18], [80, 40 + k * 18], 8), { w: 1.4, passes: 1 }); } },
  { id: 'toque', cat: 'chapeaux', name: 'Toque de chef', polys: [box(0, 20, 130, 44), bumpy(0, 100, 92, 70, 7, 0.2)],
    draw: (p) => { for (const x of [-30, 0, 30]) p.line(quad([x, 44], [x + 8, 90], [x, 140], 6), { w: 1.6, passes: 1 }); } },
  { id: 'marin', cat: 'chapeaux', name: 'Casquette de marin', polys: [ellipse(0, 30, 110, 40, 30), trap(-10, 150, 30, 130), [...quad([-70, -6], [0, -40], [80, -6], 10)]],
    draw: (p) => { p.hatch(trap(-10, 150, 30, 130), { gap: 5 }); const a = ellipse(0, 40, 18, 18, 14); p.fill(a); p.line(a, { closed: true }); p.line([[0, 30], [0, 52]], { w: 2 }); p.line(quad([-10, 34], [0, 26], [10, 34], 4), { w: 2 }); } },
  { id: 'sorciere', cat: 'chapeaux', name: 'Chapeau pointu', polys: [ellipse(0, 0, 130, 20, 30), [[-70, 4], [70, 4], [40, 120], [70, 200], [10, 140]]],
    draw: (p) => { p.hatch([[-70, 4], [70, 4], [40, 120], [70, 200], [10, 140]], { gap: 8, alpha: 0.5 }); const b = trap(4, 140, 26, 130); p.fill(b); p.line(b, { closed: true }); p.line(box(0, 15, 24, 18), { closed: true }); } },
  { id: 'cotillon', cat: 'chapeaux', name: 'Chapeau de fête', polys: [[[-60, 0], [60, 0], [0, 170]], bumpy(0, 180, 24, 24, 7, 0.3)],
    draw: (p) => { for (let k = 0; k < 4; k++) p.line([[-60 + k * 13, k * 38], [60 - k * 13, k * 38 + 20]], { w: 3, color: k % 2 ? C.bleu : C.rouge, passes: 1 }); for (let k = 0; k < 6; k++) p.dot(-30 + k * 12, 60 + (k % 3) * 25, 4); } },

  // ===== cheveux =====
  { id: 'perruque', cat: 'cheveux', name: 'Perruque poudrée', polys: [bumpy(0, 40, 130, 80, 9, 0.16, -0.2, Math.PI + 0.2), ...[-1, 1].map((s) => box(s * 120, -40, 50, 110))],
    draw: (p) => { p.curls(bumpy(0, 40, 130, 80, 9, 0.16, -0.2, Math.PI + 0.2), 40, 12); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) p.line(ellipse(s * 120, -80 + k * 36, 24, 14, 14), { closed: true, w: 2 }); } },
  { id: 'toupet', cat: 'cheveux', name: 'Toupet', polys: [[...quad([-90, 0], [-100, 90], [20, 100], 12), ...quad([20, 100], [120, 100], [80, 40], 8), ...quad([80, 40], [60, 10], [-90, 0], 8)]],
    draw: (p) => { for (let k = 0; k < 5; k++) p.line(quad([-80 + k * 10, 10], [-60 + k * 18, 70 + k * 4], [40 + k * 10, 90 - k * 8], 8), { w: 1.8, passes: 1 }); } },
  { id: 'meche', cat: 'cheveux', name: 'Mèche rebelle', polys: [[[-60, 0], [60, 0], [70, 60], [40, 30], [20, 100], [0, 36], [-30, 90], [-40, 30], [-70, 50]]],
    draw: (p) => p.hatch([[-60, 0], [60, 0], [70, 60], [40, 30], [20, 100], [0, 36], [-30, 90], [-40, 30], [-70, 50]], { gap: 7, angle: -1.2 }) },
  { id: 'nattes', cat: 'cheveux', name: 'Nattes', polys: [-1, 1].flatMap((s) => [0, 1, 2, 3, 4].map((k) => ellipse(s * 110, 40 - k * 40, 26 - k, 24, 16))),
    draw: (p) => { for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) p.line([[s * 110 - 18, 40 - k * 40 - 6], [s * 110 + 18, 40 - k * 40 + 6]], { w: 1.6, passes: 1 }); const b = box(s * 110, -168, 30, 14); p.fill(b, '#d9637a'); p.line(b, { closed: true }); } } },
  { id: 'chignon', cat: 'cheveux', name: 'Chignon', polys: [ellipse(0, 0, 60, 52, 28)],
    draw: (p) => { p.hatch(ellipse(0, 0, 60, 52, 28), { gap: 6, angle: 0.6 }); p.line(ellipse(0, 0, 30, 26, 20, 0, Math.PI * 1.6), { w: 2 }); p.line([[20, -40], [70, 30]], { w: 3 }); } },
  { id: 'crete', cat: 'cheveux', name: 'Crête', polys: [[[-80, 0], [80, 0], [70, 70], [50, 20], [30, 110], [10, 30], [-10, 130], [-26, 30], [-46, 110], [-56, 24], [-80, 70]]],
    draw: (p) => p.hatch([[-80, 0], [80, 0], [70, 70], [50, 20], [30, 110], [10, 30], [-10, 130], [-26, 30], [-46, 110], [-56, 24], [-80, 70]], { gap: 6, angle: -1.4 }) },
  { id: 'frange', cat: 'cheveux', name: 'Frange', polys: [[...ellipse(0, 0, 110, 60, 20, 0, Math.PI), [-100, -20], [-70, 0], [-50, -24], [-20, 0], [0, -26], [20, 0], [50, -24], [70, 0], [100, -20]]],
    draw: (p) => p.hatch([...ellipse(0, 0, 110, 60, 20, 0, Math.PI), [-100, -20], [100, -20]], { gap: 7, angle: -1.3 }) },

  // ===== visage =====
  { id: 'guidon', cat: 'visage', name: 'Moustache en guidon', polys: [sym([[0, 10], [40, 14], [80, 6], [104, 30], [96, 46], [86, 34], [70, -8], [30, -12], [0, -4]])],
    draw: (p) => p.hatch(sym([[0, 10], [40, 14], [80, 6], [104, 30], [96, 46], [86, 34], [70, -8], [30, -12], [0, -4]]), { gap: 4, angle: 0.3 }) },
  { id: 'morse', cat: 'visage', name: 'Moustache en morse', polys: [sym([[0, 20], [50, 22], [76, 0], [80, -50], [60, -40], [40, -50], [20, -36], [0, -44]])],
    draw: (p) => { for (let x = -70; x <= 70; x += 9) p.line([[x * 0.9, 16], [x, -40 - Math.abs(x) * 0.1]], { w: 1.6, passes: 1 }); } },
  { id: 'fine', cat: 'visage', name: 'Moustache fine', polys: [sym([[0, 6], [40, 6], [70, 14], [42, -4], [0, -4]])], draw: (p) => p.hatch(sym([[0, 6], [40, 6], [70, 14], [42, -4], [0, -4]]), { gap: 3 }) },
  { id: 'crayon', cat: 'visage', name: 'Moustache crayon', polys: [box(0, 0, 90, 8)], draw: (p) => p.hatch(box(0, 0, 90, 8), { gap: 2 }) },
  { id: 'pointue', cat: 'visage', name: 'Barbe pointue', polys: [[...quad([-90, 40], [-80, -60], [0, -130], 12), ...quad([0, -130], [80, -60], [90, 40], 12), [60, 40], [40, 0], [-40, 0], [-60, 40]]],
    draw: (p) => { for (let k = 0; k < 9; k++) p.line(quad([-60 + k * 15, 20], [-50 + k * 13, -40], [-10 + k * 3, -110], 6), { w: 1.6, passes: 1 }); } },
  { id: 'fleuve', cat: 'visage', name: 'Barbe fleuve', polys: [[...quad([-100, 40], [-120, -150], [-20, -260], 14), [0, -230], [20, -270], ...quad([20, -270], [120, -150], [100, 40], 14), [60, 40], [40, -10], [-40, -10], [-60, 40]]],
    draw: (p) => { for (let k = 0; k < 12; k++) p.line(quad([-80 + k * 15, 10], [-70 + k * 14, -100], [-30 + k * 6, -230], 8), { w: 1.6, passes: 1 }); } },
  { id: 'bouc', cat: 'visage', name: 'Bouc', polys: [[[-30, 0], [30, 0], [18, -60], [0, -80], [-18, -60]]], draw: (p) => p.hatch([[-30, 0], [30, 0], [18, -60], [0, -80], [-18, -60]], { gap: 4, angle: 1.3 }) },
  { id: 'monocle', cat: 'visage', name: 'Monocle', polys: [ellipse(0, 0, 32, 32, 26), ribbon(quad([20, -26], [50, -90], [10, -150], 10), 6)],
    custom: true, draw: (p) => { const o = ellipse(0, 0, 32, 32, 26), i = ellipse(0, 0, 24, 24, 22); p.fill(o); p.line(o, { closed: true }); p.line(i, { closed: true, w: 2 }); p.line([[-10, 12], [6, 18]], { w: 1.6, passes: 1 }); p.fill(ribbon(quad([20, -26], [50, -90], [10, -150], 10), 6)); p.line(quad([20, -26], [50, -90], [10, -150], 10), { w: 2, wob: 0.6 }); } },
  { id: 'rondes', cat: 'visage', name: 'Lunettes rondes', polys: [ellipse(-42, 0, 30, 30, 24), ellipse(42, 0, 30, 30, 24), box(0, 4, 40, 8)],
    custom: true, draw: (p) => { for (const s of [-1, 1]) { const o = ellipse(s * 42, 0, 30, 30, 24); p.fill(o); p.line(o, { closed: true }); p.line(ellipse(s * 42, 0, 24, 24, 20), { closed: true, w: 2 }); p.line([[s * 42 - 12, 10], [s * 42 - 2, 16]], { w: 1.6, passes: 1 }); } const b = box(0, 4, 40, 8); p.fill(b); p.line(quad([-14, 2], [0, 10], [14, 2], 6), { w: 2.4 }); } },
  { id: 'soleil', cat: 'visage', name: 'Lunettes de soleil', polys: [sym([[0, 10], [90, 14], [86, -18], [60, -30], [26, -20], [14, 0]])],
    draw: (p) => { for (const s of [-1, 1]) { const l = [[s * 18, 4], [s * 84, 8], [s * 80, -16], [s * 58, -26], [s * 28, -16]] as P[]; p.fill(l, '#1d1a18'); p.line([[s * 40, -2], [s * 54, 4]], { w: 2, color: '#f6f0e1', passes: 1 }); } } },
  { id: 'cacheoeil', cat: 'visage', name: 'Cache-œil', polys: [ellipse(0, 0, 30, 24, 20), ribbon([[-110, 40], [0, 6], [110, -20]], 6)],
    draw: (p) => p.hatch(ellipse(0, 0, 30, 24, 20), { gap: 4 }) },
  { id: 'pansement', cat: 'visage', name: 'Pansement', polys: [box(0, 0, 80, 22)],
    draw: (p) => { p.line(box(0, 0, 24, 18), { closed: true, w: 2 }); for (const x of [-32, -26, 26, 32]) for (const y of [-4, 4]) p.dot(x, y, 1.8); } },
  { id: 'cicatrice', cat: 'visage', name: 'Cicatrice', polys: [ribbon([[-40, 30], [0, 0], [40, -34]], 16)],
    draw: (p) => { p.line([[-36, 26], [36, -30]], { w: 2.6 }); for (let k = -3; k <= 3; k++) p.line([[k * 10 - 8, -k * 8 - 4], [k * 10 + 8, -k * 8 + 6]], { w: 1.8, passes: 1 }); } },
  { id: 'clown', cat: 'visage', name: 'Nez de clown', polys: [ellipse(0, 0, 26, 24, 24)],
    draw: (p) => { p.hatch(ellipse(0, 0, 26, 24, 24), { gap: 3, alpha: 0.8, color: C.rouge }); p.line([[-10, 8], [-4, 14]], { w: 2, color: '#f6f0e1', passes: 1 }); } },
  { id: 'coeurbouche', cat: 'visage', name: 'Bouche en cœur', polys: [heart(0, 0, 32)], draw: (p) => { p.hatch(heart(0, 0, 32), { gap: 3, color: C.rouge }); p.line([[-22, 4], [22, 4]], { w: 2 }); } },
  { id: 'joues', cat: 'visage', name: 'Joues roses', polys: [ellipse(-90, 0, 24, 16, 20), ellipse(90, 0, 24, 16, 20)], custom: true,
    draw: (p) => { for (const s of [-1, 1]) { const e = ellipse(s * 90, 0, 24, 16, 20); p.fill(e); p.hatch(e, { gap: 4, color: C.rose, alpha: 0.7 }); } } },

  // ===== cou et poitrine =====
  { id: 'papillon', cat: 'cou', name: 'Nœud papillon', polys: [[[0, 0], [-60, 26], [-60, -26], [0, 0], [60, 26], [60, -26]]],
    draw: (p) => { p.hatch([[0, 0], [-60, 26], [-60, -26]], { gap: 5 }); p.hatch([[0, 0], [60, 26], [60, -26]], { gap: 5 }); const k = ellipse(0, 0, 12, 14, 12); p.fill(k); p.line(k, { closed: true }); } },
  { id: 'cravate', cat: 'cou', name: 'Cravate', polys: [[[-16, 0], [16, 0], [28, -170], [0, -200], [-28, -170]], [[-20, 0], [20, 0], [14, 26], [-14, 26]]],
    draw: (p) => { for (let y = -20; y > -190; y -= 26) p.line([[-24, y], [24, y - 18]], { w: 3, passes: 1 }); } },
  { id: 'fraise', cat: 'cou', name: 'Fraise', polys: [bumpy(0, 0, 150, 40, 14, 0.2)],
    draw: (p) => { for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; p.line([[Math.cos(a) * 40, Math.sin(a) * 12], [Math.cos(a) * 140, Math.sin(a) * 36]], { w: 1.6, passes: 1 }); } p.fill(ellipse(0, 4, 50, 16, 20)); } },
  { id: 'echarpe', cat: 'cou', name: 'Écharpe', polys: [box(0, 0, 180, 40), [[20, -10], [70, -10], [80, -170], [40, -170]]],
    draw: (p) => { for (let x = -84; x < 90; x += 22) p.line([[x, -18], [x + 8, 18]], { w: 3, color: C.rouge, passes: 1 }); for (let y = -30; y > -160; y -= 24) p.line([[24 + (y + 30) * -0.1, y], [72 + (y + 30) * -0.06, y]], { w: 3, color: C.rouge, passes: 1 }); for (let x = 44; x < 82; x += 8) p.line([[x, -170], [x, -186]], { w: 1.6, passes: 1 }); } },
  { id: 'perles', cat: 'cou', name: 'Collier de perles', polys: quad([-100, 20], [0, -110], [100, 20], 12).map(([x, y]) => ellipse(x, y, 12, 12, 12)), custom: true,
    draw: (p) => { for (const [x, y] of quad([-100, 20], [0, -110], [100, 20], 12)) { const e = ellipse(x, y, 12, 12, 12); p.fill(e); p.line(e, { closed: true, w: 2 }); p.dot(x - 4, y + 4, 2.5, 2.5, '#ffffff'); } } },
  { id: 'medailles', cat: 'cou', name: 'Médailles', polys: [-1, 0, 1].flatMap((k) => [box(k * 40, 30, 28, 40), ellipse(k * 40, -14, 18, 18, 18)]),
    draw: (p) => { for (const k of [-1, 0, 1]) { p.hatch(box(k * 40, 30, 28, 40), { angle: 1.57, gap: 5, color: [C.rouge, C.bleu, C.vert][k + 1] }); p.line(star(k * 40, -14, 12, 5), { closed: true, w: 2 }); } } },
  { id: 'tricolore', cat: 'cou', name: 'Écharpe de maire', polys: [ribbon([[-130, 90], [0, 0], [130, -110]], 46)],
    draw: (p) => { p.hatch(ribbon([[-130, 90], [0, 0], [130, -110]], 46), { clip2: ribbon([[-140, 106], [0, 16], [140, -94]], 16), gap: 4, color: C.bleu }); p.hatch(ribbon([[-130, 90], [0, 0], [130, -110]], 46), { clip2: ribbon([[-120, 74], [0, -16], [120, -126]], 16), gap: 4, color: C.rouge }); } },
  { id: 'rose', cat: 'cou', name: 'Rose à la boutonnière', polys: [bumpy(0, 20, 30, 30, 6, 0.2), ribbon([[0, 0], [6, -70]], 8), ellipse(18, -36, 18, 8, 12)],
    draw: (p) => { p.hatch(bumpy(0, 20, 30, 30, 6, 0.2), { gap: 4, color: C.rouge }); p.line(ellipse(0, 20, 14, 12, 14, 0, Math.PI * 1.7), { w: 2 }); p.hatch(ellipse(18, -36, 18, 8, 12), { gap: 4, color: C.vert }); } },
  { id: 'gousset', cat: 'cou', name: 'Montre à gousset', polys: [ellipse(0, 0, 34, 34, 28), ribbon(quad([0, 34], [-80, 80], [-160, 40], 12), 6)], custom: true,
    draw: (p) => { const o = ellipse(0, 0, 34, 34, 28); p.fill(o); p.line(o, { closed: true }); p.line(ellipse(0, 0, 27, 27, 24), { closed: true, w: 1.6 }); p.line([[0, 0], [0, 18]], { w: 2.4 }); p.line([[0, 0], [12, -6]], { w: 2.4 }); p.line(quad([0, 34], [-80, 80], [-160, 40], 12), { w: 2, wob: 0.5 }); for (const [x, y] of quad([0, 34], [-80, 80], [-160, 40], 12)) p.dot(x, y, 2.5); } },
  { id: 'sherif', cat: 'cou', name: 'Étoile de shérif', polys: [star(0, 0, 50, 24, 6)], draw: (p) => { p.line(ellipse(0, 0, 18, 18, 16), { closed: true, w: 2 }); for (const [x, y] of star(0, 0, 50, 24, 6).filter((_, i) => i % 2 === 0)) p.dot(x * 0.92, y * 0.92, 4); p.hatch(star(0, 0, 50, 24, 6), { gap: 7, alpha: 0.4, color: C.or }); } },
  { id: 'epaulette', cat: 'cou', name: 'Épaulette', polys: [[[-60, 0], [60, 10], [64, -24], [-56, -30]]],
    draw: (p) => { p.hatch([[-60, 0], [60, 10], [64, -24], [-56, -30]], { gap: 6, alpha: 0.4, color: C.or }); for (let k = 0; k < 8; k++) p.line([[-54 + k * 16, -28], [-52 + k * 16, -60]], { w: 2.4, passes: 1 }); } },

  // ===== objets =====
  { id: 'plume', cat: 'objets', name: 'Plume et encrier', polys: [trap(-60, 80, 0, 60), box(0, 6, 40, 14), ribbon(quad([0, -20], [20, 80], [80, 170], 12), 4, 44)],
    draw: (p) => { p.hatch(trap(-60, 80, -20, 76), { gap: 4 }); const f = quad([0, -20], [20, 80], [80, 170], 12); p.line(f, { w: 2 }); for (let i = 3; i < f.length; i++) p.line([f[i], [f[i][0] - 18, f[i][1] + 4]], { w: 1.4, passes: 1 }); } },
  { id: 'parchemin', cat: 'objets', name: 'Parchemin', polys: [box(0, 0, 130, 160), ellipse(0, 80, 74, 14, 20), ellipse(0, -80, 74, 14, 20)],
    draw: (p) => { for (let y = 50; y > -60; y -= 16) p.line([[-50, y], [40 - (y % 3) * 6, y]], { w: 1.4, passes: 1 }); } },
  { id: 'traite', cat: 'objets', name: 'Traité signé', polys: [box(0, 0, 140, 180)],
    draw: (p) => { p.line([[-40, 70], [40, 70]], { w: 3 }); for (let y = 46; y > -30; y -= 14) p.line([[-56, y], [56, y]], { w: 1.2, passes: 1 }); p.line([[-50, -56], [-30, -46], [-14, -62], [10, -48], [34, -58]], { w: 2.2 }); const s = bumpy(40, -70, 20, 20, 8, 0.2); p.fill(s, C.rouge); p.line(s, { closed: true, w: 2 }); } },
  { id: 'pipe', cat: 'objets', name: 'Pipe', polys: [ribbon(quad([-90, 30], [-30, 10], [10, -10], 10), 12), [...ellipse(30, -10, 30, 40, 20, Math.PI, Math.PI * 2), [60, 30], [0, 30]]],
    draw: (p) => { p.hatch([...ellipse(30, -10, 30, 40, 20, Math.PI, Math.PI * 2), [60, 30], [0, 30]], { gap: 5, alpha: 0.5 }); for (let k = 0; k < 3; k++) p.line(quad([30 + k * 8, 40 + k * 30], [10 + k * 8, 56 + k * 30], [34 + k * 8, 66 + k * 30], 6), { w: 1.6, passes: 1 }); } },
  { id: 'cigare', cat: 'objets', name: 'Cigare', polys: [box(0, 0, 150, 22)], draw: (p) => { p.hatch(box(-10, 0, 120, 22), { gap: 6, alpha: 0.5 }); p.line(box(-30, 0, 18, 24), { closed: true, w: 2 }); p.hatch(box(68, 0, 14, 22), { gap: 3 }); } },
  { id: 'vin', cat: 'objets', name: 'Verre de vin', polys: [[...ellipse(0, 50, 44, 60, 20, Math.PI, Math.PI * 2), [44, 90], [-44, 90]], box(0, -40, 10, 60), ellipse(0, -70, 36, 8, 16)],
    draw: (p) => { p.hatch([...ellipse(0, 50, 44, 60, 20, Math.PI, Math.PI * 2), [44, 40], [-44, 40]], { gap: 4, color: C.rouge }); p.line([[-28, 70], [-22, 30]], { w: 2, passes: 1 }); } },
  { id: 'the', cat: 'objets', name: 'Tasse de thé', polys: [[[-50, 50], [50, 50], [40, -20], [-40, -20]], ellipse(62, 20, 20, 22, 16), ellipse(0, -24, 74, 10, 20)],
    draw: (p) => { p.line(ellipse(62, 20, 10, 12, 12), { closed: true, w: 2 }); for (let k = -1; k <= 1; k++) p.line(quad([k * 20, 60], [k * 20 - 12, 84], [k * 20 + 4, 104], 6), { w: 1.6, passes: 1 }); p.line(quad([-40, 20], [0, 10], [40, 20], 6), { w: 1.6, passes: 1 }); } },
  { id: 'longuevue', cat: 'objets', name: 'Longue-vue', polys: [ribbon([[-120, -40], [120, 40]], 40, 22)],
    draw: (p) => { for (const t of [-0.3, 0.2]) { const x = t * 240, y = t * 80; p.line([[x - 6, y - 22], [x + 6, y + 22]], { w: 2.6 }); } p.hatch(ribbon([[-120, -40], [-60, -20]], 40, 36), { gap: 5, alpha: 0.5, color: C.or }); } },
  { id: 'canne', cat: 'objets', name: 'Canne', polys: [ribbon([[0, -160], [0, 160], ...ellipse(-30, 160, 30, 30, 12, 0, Math.PI).slice(1)], 12)],
    draw: (p) => { p.hatch(ribbon([[0, -160], [0, 120]], 12), { gap: 6, alpha: 0.5 }); p.line([[-6, -150], [6, -150]], { w: 2 }); } },
  { id: 'eventail', cat: 'objets', name: 'Éventail', polys: [[[0, 0], ...ellipse(0, 0, 110, 110, 20, Math.PI * 0.15, Math.PI * 0.85)]],
    draw: (p) => { for (let k = 0; k <= 8; k++) { const a = Math.PI * (0.15 + (k * 0.7) / 8); p.line([[0, 0], [Math.cos(a) * 108, Math.sin(a) * 108]], { w: 1.6, passes: 1 }); } p.line(ellipse(0, 0, 60, 60, 14, Math.PI * 0.15, Math.PI * 0.85), { w: 1.6, passes: 1 }); p.hatch([[0, 0], ...ellipse(0, 0, 110, 110, 20, Math.PI * 0.15, Math.PI * 0.85)], { clip2: ellipse(0, 0, 110, 110, 20).concat(), gap: 12, alpha: 0.25, color: C.rose }); } },
  { id: 'journal', cat: 'objets', name: 'Journal', polys: [box(0, 0, 160, 200)],
    draw: (p) => { p.line([[-66, 80], [66, 80]], { w: 5 }); p.line([[-66, 66], [66, 66]], { w: 1.6 }); const ph = box(-30, 20, 70, 60); p.hatch(ph, { gap: 5 }); p.line(ph, { closed: true, w: 2 }); for (let y = 46; y > -80; y -= 12) p.line([[20, y], [66, y]], { w: 1.2, passes: 1 }); for (let y = -20; y > -80; y -= 12) p.line([[-66, y], [8, y]], { w: 1.2, passes: 1 }); } },
  { id: 'or', cat: 'objets', name: "Sac d'or", polys: [[...bumpy(0, -10, 70, 66, 6, 0.08, -Math.PI * 0.75, Math.PI * 0.75 - Math.PI * 2 + Math.PI * 2), [20, 60], [36, 84], [-36, 84], [-20, 60]]],
    draw: (p) => { p.line([[-24, 56], [24, 56]], { w: 3 }); p.line([[-12, 20], [-12, -40]], { w: 3 }); p.line([[12, 20], [12, -40]], { w: 3 }); p.line(quad([24, 0], [-30, 10], [-20, -14], 6), { w: 3 }); p.line(quad([-20, -14], [30, -30], [-24, -40], 6), { w: 3 }); p.hatch(bumpy(0, -10, 70, 66, 6, 0.08), { gap: 10, alpha: 0.3, color: C.or }); } },
  { id: 'pigeon', cat: 'objets', name: 'Pigeon voyageur', polys: [ellipse(0, 0, 70, 40, 24), ellipse(56, 34, 26, 24, 18), [[80, 38], [104, 30], [80, 26]], [[-60, 10], [-110, 30], [-100, -10]], [[-20, 20], [10, 90], [30, 20]]],
    draw: (p) => { p.dot(60, 40, 4); p.line(quad([-10, 22], [10, 70], [24, 22], 6), { w: 1.6, passes: 1 }); const m = box(-10, -24, 30, 18); p.fill(m); p.line(m, { closed: true, w: 2 }); p.line([[-20, -40], [-24, -56]], { w: 2 }); p.line([[10, -40], [14, -56]], { w: 2 }); } },
  { id: 'bombe', cat: 'objets', name: 'Bombe', polys: [ellipse(0, 0, 54, 54, 28), box(20, 52, 24, 18), ribbon(quad([24, 60], [40, 90], [70, 86], 8), 6)],
    draw: (p) => { p.hatch(ellipse(0, 0, 54, 54, 28), { gap: 4 }); p.line([[-30, 20], [-16, 34]], { w: 3, color: '#f6f0e1', passes: 1 }); const s = star(74, 90, 18, 7, 6); p.fill(s, '#e8a33a'); p.line(s, { closed: true, w: 2 }); } },
  { id: 'drapeaublanc', cat: 'objets', name: 'Drapeau blanc', polys: [ribbon([[0, -160], [0, 120]], 10), [...quad([4, 120], [60, 140], [120, 110], 8), ...quad([120, 110], [110, 70], [120, 30], 6), ...quad([120, 30], [60, 60], [4, 40], 8)]],
    draw: (p) => p.line(quad([30, 100], [60, 90], [90, 96], 6), { w: 1.4, passes: 1 }) },
  { id: 'carte', cat: 'objets', name: "Carte d'Europe", polys: [[[-100, 70], [-34, 80], [34, 70], [100, 80], [100, -70], [34, -80], [-34, -70], [-100, -80]]],
    draw: (p) => { for (const x of [-34, 34]) p.line([[x, 76], [x, -76]], { w: 1.4, passes: 1 }); p.line([[-80, 10], [-60, 40], [-30, 30], [0, 50], [30, 20], [60, 30], [80, 0], [60, -30], [20, -20], [0, -50], [-30, -30], [-60, -40], [-80, 10]], { w: 2 }); p.line([[-40, 0], [10, 10], [40, -10]], { w: 2, color: C.rouge, passes: 1 }); p.line([[34, -14], [40, -10], [32, -4]], { w: 2, color: C.rouge, passes: 1 }); } },

  // ===== rigolo =====
  { id: 'bulle', cat: 'rigolo', name: 'Bulle « ?! »', polys: [[...ellipse(0, 20, 80, 56, 30, -Math.PI * 0.4, Math.PI * 1.45), [-30, -40], [-50, -76], [-6, -36]]],
    draw: (p) => { p.line([[-22, 44], [-10, 54], [2, 44], [-12, 30], [-12, 16]], { w: 5 }); p.dot(-12, 2, 5); p.line([[24, 54], [24, 16]], { w: 5 }); p.dot(24, 2, 5); } },
  { id: 'coeurs', cat: 'rigolo', name: 'Cœurs', polys: [heart(-30, 0, 30), heart(30, 30, 22), heart(10, -40, 16)], draw: (p) => { for (const h of [heart(-30, 0, 30), heart(30, 30, 22), heart(10, -40, 16)]) p.hatch(h, { gap: 4, color: C.rouge }); } },
  { id: 'orage', cat: 'rigolo', name: "Nuage d'orage", polys: [bumpy(0, 30, 100, 46, 8, 0.25), [[-10, -10], [20, -10], [4, -50], [26, -50], [-20, -120], [-4, -60], [-24, -60]]],
    draw: (p) => { p.hatch(bumpy(0, 30, 100, 46, 8, 0.25), { gap: 7, alpha: 0.6 }); p.hatch([[-10, -10], [20, -10], [4, -50], [26, -50], [-20, -120], [-4, -60], [-24, -60]], { gap: 4, color: '#e0a72a' }); } },
  { id: 'ko', cat: 'rigolo', name: 'Étoiles de K.O.', polys: [ribbon(ellipse(0, 0, 110, 30, 30, Math.PI * 0.05, Math.PI * 1.95), 8), star(-100, 0, 26, 11), star(40, 24, 22, 9), star(60, -26, 20, 8)],
    draw: (p) => { for (const s of [star(-100, 0, 26, 11), star(40, 24, 22, 9), star(60, -26, 20, 8)]) p.hatch(s, { gap: 4, color: '#e0a72a' }); } },
  { id: 'aureole', cat: 'rigolo', name: 'Auréole', polys: [ribbon(ellipse(0, 0, 90, 22, 36), 16)], custom: true,
    draw: (p) => { const r = ribbon(ellipse(0, 0, 90, 22, 36), 16); p.fill(r); p.hatch(r, { gap: 5, alpha: 0.6, color: C.or }); p.line(ellipse(0, 0, 98, 30, 36), { closed: true, w: 2 }); p.line(ellipse(0, 0, 82, 14, 36), { closed: true, w: 2 }); } },
  { id: 'cornes', cat: 'rigolo', name: 'Cornes de diable', polys: [-1, 1].map((s) => [[s * 70, 0], [s * 120, 0], ...quad([s * 120, 0], [s * 140, 60], [s * 160, 110], 8), ...quad([s * 160, 110], [s * 100, 60], [s * 70, 0], 8)] as P[]),
    draw: (p) => { for (const s of [-1, 1]) p.hatch([[s * 70, 0], [s * 120, 0], [s * 160, 110]], { gap: 4, color: C.rouge }); } },
  { id: 'sueur', cat: 'rigolo', name: 'Gouttes de sueur', polys: ([[0, 0], [40, -30], [-10, -60]] as P[]).map(([x, y]) => [...quad([x, y + 30], [x - 18, y - 2], [x, y - 12], 6), ...quad([x, y - 12], [x + 18, y - 2], [x, y + 30], 6)] as P[]),
    draw: (p) => { for (const [x, y] of [[0, 0], [40, -30], [-10, -60]]) p.line([[x - 4, y + 4], [x - 2, y - 4]], { w: 1.6, color: C.bleu, passes: 1 }); } },
];

/** Dessine un accessoire : contours + détails (le fond papier est déjà posé). */
export function drawSticker(pen: Pen, d: StickerDef, color?: string) {
  if (!d.custom) for (const p of d.polys) { pen.fill(p); }
  // couleur du pays : un lavis de crayon de couleur et quelques hachures, sous l'encre
  if (color && !d.custom) for (const p of d.polys) { pen.wash(p, color, 0.32); pen.hatch(p, { gap: 9, angle: 0.9, color, alpha: 0.45, w: 2 }); }
  if (!d.custom) for (const p of d.polys) { pen.line(p, { closed: true, w: 3 }); }
  d.draw?.(pen);
}
export function bbox(d: StickerDef) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of d.polys) for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1 };
}
