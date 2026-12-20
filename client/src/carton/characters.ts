// Les sept personnages dessinés au stylo, leurs silhouettes (qui donnent la forme du carton) et leurs expressions.
import { Pen, type P, ellipse, quad, bumpy, mirror } from './sketch';

export type Emotion = 'neutre' | 'joie' | 'colere' | 'tristesse' | 'surprise' | 'mefiance' | 'rire';
export const EMOTIONS: { id: Emotion; label: string; key: string }[] = [
  { id: 'neutre', label: '😐 Neutre', key: '1' },
  { id: 'joie', label: '😄 Joie', key: '2' },
  { id: 'colere', label: '😠 Colère', key: '3' },
  { id: 'tristesse', label: '😢 Tristesse', key: '4' },
  { id: 'surprise', label: '😲 Surprise', key: '5' },
  { id: 'mefiance', label: '🤨 Méfiance', key: '6' },
  { id: 'rire', label: '🤣 Rire', key: '7' },
];

/** Ce qui change d'une image à l'autre sur le visage. */
export interface Face { emo: Emotion; mouth: number; blink: boolean; look: number }

type Nose = 'rond' | 'crochet' | 'pointu' | 'long' | 'retrousse';
type Eyes = 'point' | 'ovale' | 'lourd' | 'cils';
export interface CharDef {
  id: string; name: string;
  head: { y: number; w: number; h: number; n: number; jaw: number };
  sh: { y: number; w: number; slope: number };
  neck: number; ears: number; nose: Nose; eyes: Eyes;
  /** cheveux dessinés derrière la tête (font partie de la découpe) */
  back?: (d: CharDef) => P[][];
  /** cheveux / barbe dessinés devant */
  front?: (d: CharDef) => P[][];
  hairStyle: 'hachures' | 'boucles' | 'blanc';
  /** pièces de silhouette en plus (col relevé, barbe…) */
  extra?: (d: CharDef) => P[][];
  extraHatch?: boolean;
  costume: (pen: Pen, d: CharDef) => void;
  details?: (pen: Pen, d: CharDef) => void;
  /** hauteur où se pose un chapeau, et zone du badge */
  hatY: number; badge: P;
}

// ---------- géométrie commune ----------
export function headPts(d: CharDef, grow = 0): P[] {
  const { y, w, h, n, jaw } = d.head, out: P[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let px = (w + grow) * Math.sign(c) * Math.abs(c) ** (2 / n);
    const py = (h + grow) * Math.sign(s) * Math.abs(s) ** (2 / n);
    if (py < 0) px *= 1 - (1 - jaw) * (-py / h) ** 1.4;
    out.push([px, y + py]);
  }
  return out;
}
export function bodyPts(d: CharDef): P[] {
  const { y, w, slope } = d.sh, r = 75;
  const left: P[] = [[-w - 25, 0], [-w, y - r - 40], ...ellipse(-w + r, y - r, r, r, 10, Math.PI, Math.PI / 2).slice(1), [-d.neck - 28, y + slope], [-d.neck - 6, y + slope + 16]];
  return [...left, ...mirror(left)];
}
export function neckPts(d: CharDef): P[] {
  const top = d.head.y - d.head.h * 0.55, b = d.sh.y - 10;
  return [[-d.neck, b], [-d.neck, top], [d.neck, top], [d.neck, b]];
}
const ear = (d: CharDef, s: number) => ellipse(s * d.head.w * 0.97, d.head.y - d.head.h * 0.08, d.ears * 0.62, d.ears, 18);
/** Toutes les pièces qui forment la découpe. */
export function silhouette(d: CharDef): P[][] {
  const parts = [bodyPts(d), neckPts(d), headPts(d)];
  if (d.ears) parts.push(ear(d, -1), ear(d, 1));
  if (d.back) parts.push(...d.back(d));
  if (d.front) parts.push(...d.front(d));
  if (d.extra) parts.push(...d.extra(d));
  return parts;
}
export function anchors(d: CharDef) {
  const { y, w, h } = d.head;
  const eyeY = y + h * 0.14, eyeDX = w * 0.4, eyeR = w * 0.16;
  return { eyeY, eyeDX, eyeR, browY: eyeY + eyeR * 1.35 + 14, noseY: y - h * 0.12, mouthY: y - h * 0.5, mouthW: w * 0.52 };
}

// ---------- expressions ----------
interface Expr { bl: [number, number]; br: [number, number]; lift: number; eye: 'n' | 'grand' | 'mi' | 'colere' | 'triste' | 'ferme'; smile: number; asym: number; open: number; ow: number; extra?: 'veine' | 'larme' | 'ha' | 'joues' }
const EXPR: Record<Emotion, Expr> = {
  neutre: { bl: [0, 0], br: [0, 0], lift: 0, eye: 'n', smile: 0.15, asym: 0, open: 0, ow: 1 },
  joie: { bl: [4, -4], br: [4, -4], lift: 10, eye: 'n', smile: 1, asym: 0, open: 0, ow: 1.1, extra: 'joues' },
  colere: { bl: [-20, 8], br: [-20, 8], lift: -4, eye: 'colere', smile: -0.7, asym: 0, open: 0, ow: 0.9, extra: 'veine' },
  tristesse: { bl: [16, -12], br: [16, -12], lift: 4, eye: 'triste', smile: -0.9, asym: 0, open: 0, ow: 0.85, extra: 'larme' },
  surprise: { bl: [6, 6], br: [6, 6], lift: 26, eye: 'grand', smile: 0, asym: 0, open: 0.6, ow: 0.5 },
  mefiance: { bl: [-10, -4], br: [10, 14], lift: 2, eye: 'mi', smile: 0.35, asym: 1, open: 0, ow: 0.9 },
  rire: { bl: [6, -2], br: [6, -2], lift: 14, eye: 'ferme', smile: 1.2, asym: 0, open: 0.75, ow: 1.2, extra: 'ha' },
};

function drawEye(pen: Pen, d: CharDef, side: number, f: Face, e: Expr) {
  const A = anchors(d);
  const x = side * A.eyeDX, y = A.eyeY;
  const big = e.eye === 'grand' ? 1.35 : 1;
  const rx = A.eyeR * big, ry = A.eyeR * 1.2 * big;
  const look = f.look * rx * 0.45;
  const state = f.blink ? 'cligne' : e.eye;
  if (state === 'ferme') { pen.line(quad([x - rx, y - 4], [x, y + ry * 1.1], [x + rx, y - 4]), { w: 3.4 }); return; }
  if (state === 'cligne') { pen.line(quad([x - rx, y], [x, y - ry * 0.5], [x + rx, y]), { w: 3.4 }); return; }
  const oval = ellipse(x, y, rx, ry, 28);
  if (d.eyes === 'point' && state !== 'grand') {
    pen.dot(x + look, y, rx * 0.5, ry * 0.62);
  } else {
    pen.fill(oval);
    pen.line(oval, { w: 2.6, closed: true });
    const pr = state === 'grand' ? rx * 0.28 : rx * 0.45;
    pen.dot(x + look, y - ry * 0.1, pr, pr * 1.1);
    pen.dot(x + look + pr * 0.35, y - ry * 0.1 + pr * 0.4, pr * 0.25, pr * 0.25, '#f6f0e1');
  }
  // paupière : on « efface » au-dessus de la ligne de paupière puis on trace la paupière
  let lid: [number, number] | null = null;   // hauteur de la paupière côté intérieur / extérieur (0 = milieu)
  if (state === 'mi') lid = [0.1, 0.1];
  if (state === 'colere') lid = [-0.15, 0.6];
  if (state === 'triste') lid = [0.55, -0.1];
  if (d.eyes === 'lourd' && !lid) lid = [0.45, 0.45];
  if (lid) {
    const yi = y + ry * lid[0], yo = y + ry * lid[1];
    const xi = x - side * rx * 1.25, xo = x + side * rx * 1.25;
    pen.fill([[xi, yi], [xo, yo], [xo, y + ry * 1.5], [xi, y + ry * 1.5]]);
    pen.line([[xi + side * 4, yi], [xo - side * 4, yo]], { w: 3.6 });
  }
  if (d.eyes === 'cils' && state !== 'mi') {
    for (let k = 0; k < 3; k++) {
      const a = Math.PI * (0.25 + k * 0.17); const ax = x + side * Math.cos(a) * rx * 1.02, ay = y + Math.sin(a) * ry;
      pen.line([[ax, ay], [ax + side * 9, ay + 9]], { w: 2.4, passes: 1 });
    }
  }
}

function drawMouth(pen: Pen, d: CharDef, f: Face, e: Expr) {
  const A = anchors(d);
  const open = Math.max(e.open, [0, 0.3, 0.6, 1][f.mouth]);
  const w = A.mouthW * e.ow * (open > 0.5 && e.ow < 0.7 ? 1 : 1) / 2;
  const mx = e.asym * 10, my = A.mouthY;
  const c = e.smile;
  const L: P = [mx - w, my + c * 16 - e.asym * 6], R: P = [mx + w, my + c * 16 + e.asym * 10];
  const h = open * d.head.h * 0.42;
  if (open < 0.05) {
    pen.line(quad(L, [mx, my - c * 22], R), { w: 3.4 });
    if (Math.abs(c) > 0.5) for (const s of [L, R]) pen.line([[s[0] - Math.sign(mx - s[0]) * 6, s[1] + 6 * Math.sign(c)], [s[0] + Math.sign(mx - s[0]) * 2, s[1] - 4 * Math.sign(c)]], { w: 2.2, passes: 1 });
    return;
  }
  const upper = quad(L, [mx, my + open * 8 - c * 14], R);
  const lower = quad(R, [mx, my - h - c * 18], L);
  const shape = [...upper, ...lower];
  pen.fill(shape, '#1d1a18');
  // langue
  const tl = quad([mx - w * 0.45, my - h * 0.62 - c * 6], [mx, my - h * 0.2], [mx + w * 0.45, my - h * 0.62 - c * 6], 10);
  pen.line(tl, { w: 2.2, color: '#f6f0e1', passes: 1 });
  if (e.eye === 'colere' || c > 0.9) {   // dents du haut
    const tooth = quad([L[0] + w * 0.25, L[1] - 3], [mx, my + open * 8 - c * 14 - 12], [R[0] - w * 0.25, R[1] - 3], 10);
    pen.fill([...quad(L, [mx, my + open * 8 - c * 14], R, 10), ...tooth.reverse()], '#f6f0e1');
  }
  pen.line(shape, { w: 3.2, closed: true });
}

function drawBrows(pen: Pen, d: CharDef, e: Expr) {
  const A = anchors(d);
  for (const side of [-1, 1]) {
    const [inn, out] = side < 0 ? e.bl : e.br;
    const xi = side * (A.eyeDX - A.eyeR * 1.1), xo = side * (A.eyeDX + A.eyeR * 1.4), y = A.browY + e.lift;
    pen.line(quad([xi, y + inn], [(xi + xo) / 2, y + (inn + out) / 2 + 8], [xo, y + out], 8), { w: 6.5, wob: 1.2 });
  }
}

function drawNose(pen: Pen, d: CharDef) {
  const A = anchors(d), y = A.noseY, top = A.eyeY - 8;
  switch (d.nose) {
    case 'rond': pen.line(ellipse(4, y + 6, 22, 20, 20, Math.PI * 0.75, Math.PI * 2.25), { w: 3 }); pen.dot(-6, y - 4, 3); pen.dot(14, y - 4, 3); break;
    case 'crochet': pen.line([[-4, top], [6, y + 30], [22, y + 2], [14, y - 12], [0, y - 10]], { w: 3 }); break;
    case 'pointu': pen.line([[-2, top], [10, y + 14], [24, y - 6], [4, y - 10]], { w: 3 }); break;
    case 'long': pen.line([[-4, top], [8, y + 8], [26, y - 24], [14, y - 30], [-2, y - 18]], { w: 3 }); break;
    case 'retrousse': pen.line([[-2, top + 8], [4, y + 10], [18, y - 2], [10, y - 8]], { w: 3 }); pen.dot(6, y - 4, 2.6); break;
  }
}

function drawExtra(pen: Pen, d: CharDef, e: Expr, t: number) {
  const A = anchors(d), { w, h, y } = d.head;
  if (e.extra === 'veine') {
    const vx = w * 0.55, vy = y + h * 0.62;
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) pen.line(quad([vx + Math.cos(a) * 6, vy + Math.sin(a) * 6], [vx + Math.cos(a + 0.4) * 16, vy + Math.sin(a + 0.4) * 16], [vx + Math.cos(a + 0.8) * 22, vy + Math.sin(a + 0.8) * 22], 6), { w: 3, passes: 1 });
  }
  if (e.extra === 'larme') {
    const lx = A.eyeDX + A.eyeR * 0.3, ly = A.eyeY - A.eyeR * 1.6 - (t % 3) * 6;
    const drop = [...quad([lx, ly + 18], [lx - 12, ly - 2], [lx, ly - 8], 6), ...quad([lx, ly - 8], [lx + 12, ly - 2], [lx, ly + 18], 6)];
    pen.line(drop, { w: 2.4, closed: true });
  }
  if (e.extra === 'joues') for (const s of [-1, 1]) for (let k = 0; k < 3; k++) pen.line([[s * (A.eyeDX + 4 + k * 9), A.mouthY + 30], [s * (A.eyeDX - 2 + k * 9), A.mouthY + 18]], { w: 2, passes: 1 });
  if (e.extra === 'ha') {
    for (const s of [-1, 1]) {
      const bx = s * (w + 70), by = y + h * 0.3;
      for (let k = 0; k < 3; k++) pen.line([[bx + s * k * 4, by - 30 + k * 30], [bx + s * (k * 4 + 34), by - 40 + k * 34]], { w: 3, passes: 1 });
    }
  }
}

// ---------- cheveux génériques ----------
function drawHair(pen: Pen, d: CharDef, parts: P[][]) {
  for (const p of parts) {
    pen.fill(p);
    if (d.hairStyle === 'hachures') { pen.hatch(p, { angle: -1.1, gap: 7 }); pen.hatch(p, { angle: -0.6, gap: 14, alpha: 0.4 }); }
    if (d.hairStyle === 'boucles') pen.curls(p, 90, 11);
    if (d.hairStyle === 'blanc') for (let k = 0; k < 9; k++) {
      const i = Math.floor(pen.rand() * (p.length - 4)); const a = p[i], b = p[Math.min(p.length - 1, i + 3)];
      pen.line([a, [(a[0] + b[0]) / 2 * 0.85, (a[1] + b[1]) / 2 - 18]], { w: 1.8, passes: 1 });
    }
    pen.line(p, { w: 3, closed: true });
  }
}

/** Dessine le personnage entier sur le canevas. */
export function drawCharacter(pen: Pen, d: CharDef, f: Face, t: number) {
  const e = EXPR[f.emo];
  if (d.back) drawHair(pen, d, d.back(d));
  // le cou d'abord : les vêtements passent par-dessus
  const nk = neckPts(d), nb = d.sh.y + d.sh.slope + 8;
  pen.fill(nk);
  pen.line([[-d.neck, nb], nk[1]], { w: 3 }); pen.line([[d.neck, nb], nk[2]], { w: 3 });
  pen.hatch(nk, { clip2: [[-200, d.head.y - d.head.h * 0.55], [200, d.head.y - d.head.h * 0.55], [200, d.head.y - d.head.h * 0.55 - 40], [-200, d.head.y - d.head.h * 0.55 - 30]], gap: 6 });
  const body = bodyPts(d);
  pen.line(body.slice(1, -1), { w: 3.4 });
  d.costume(pen, d);
  // pièces en plus (col relevé, barbe…) : leur contour suit exactement la découpe
  if (d.extra) for (const p of d.extra(d)) { pen.fill(p); if (d.extraHatch) pen.hatch(p, { gap: 7, alpha: 0.6 }); pen.line(p, { w: 3, closed: true }); }
  if (d.ears) for (const s of [-1, 1]) {
    const e1 = ear(d, s); pen.fill(e1); pen.line(e1, { w: 3, closed: true });
    pen.line(ellipse(s * d.head.w * 1.0, d.head.y - d.head.h * 0.08, d.ears * 0.28, d.ears * 0.55, 10, s > 0 ? -1.4 : Math.PI - 1.4 + 2.8 - 2.8, s > 0 ? 1.4 : Math.PI + 1.4), { w: 2, passes: 1 });
  }
  const head = headPts(d);
  pen.fill(head);
  pen.line(head, { w: 3.6, closed: true });
  // ombre sous le menton, du côté opposé à la lumière
  pen.hatch(head, { clip2: [[d.head.w * 0.55, d.head.y + d.head.h], [d.head.w * 2, d.head.y + d.head.h], [d.head.w * 2, d.head.y - d.head.h * 2], [d.head.w * 0.62, d.head.y - d.head.h * 2]], gap: 10, alpha: 0.35 });
  if (d.front) drawHair(pen, d, d.front(d));
  drawBrows(pen, d, e);
  for (const s of [-1, 1]) drawEye(pen, d, s, f, e);
  drawNose(pen, d);
  d.details?.(pen, d);   // avant la bouche : la barbe ne doit pas la recouvrir
  drawMouth(pen, d, f, e);
  drawExtra(pen, d, e, t);
}

/** Cheveux plaqués avec une raie sur le côté : calotte qui suit le haut du crâne. */
function slick(d: CharDef, part = -0.25): P[] {
  const { y, w, h } = d.head;
  const cap = headPts(d, 7).filter(([, py]) => py > y + h * 0.28).sort((a, b) => b[0] - a[0]);
  return [...cap,
    ...quad([-w * 1.02, y + h * 0.3], [-w * 0.75, y + h * 0.62], [part * w, y + h * 0.8], 8),
    ...quad([part * w, y + h * 0.8], [w * 0.25, y + h * 0.5], [w * 1.02, y + h * 0.3], 8)];
}

// ---------- costumes ----------
function lapels(pen: Pen, d: CharDef, depth: number, open = 40) {
  const y = d.sh.y + d.sh.slope + 14, n = d.neck;
  for (const s of [-1, 1]) {
    pen.line([[s * (n + 6), y], [s * (n + open), y - 70], [s * 20, y - depth]], { w: 3 });
    pen.line([[s * (n + open), y - 70], [s * (n + open + 26), y - 56]], { w: 2.6 });
  }
}
function buttons(pen: Pen, x: number, y0: number, n: number, gap = 34) { for (let i = 0; i < n; i++) { pen.dot(x, y0 - i * gap, 6); } }
function sideShade(pen: Pen, d: CharDef) {
  pen.hatch(bodyPts(d), { clip2: [[d.sh.w * 0.62, 0], [600, 0], [600, 1000], [d.sh.w * 0.72, 1000]], gap: 9, alpha: 0.5 });
}

const DEFS: CharDef[] = [
  {
    id: 'diplomate', name: 'Le Diplomate',
    head: { y: 720, w: 96, h: 118, n: 2.4, jaw: 0.86 }, sh: { y: 520, w: 232, slope: 6 }, neck: 34, ears: 22, nose: 'rond', eyes: 'point',
    hairStyle: 'hachures',
    front: (d) => [-1, 1].map((s) => bumpy(s * d.head.w * 0.95, d.head.y + d.head.h * 0.22, 26, 44, 4, 0.18, 0, Math.PI * 2, 3)),
    costume: (pen, d) => {
      const y = d.sh.y + d.sh.slope + 14;
      pen.line([[-d.neck - 4, y + 4], [0, y - 40], [d.neck + 4, y + 4]], { w: 3 });           // col de chemise
      const tie: P[] = [[-12, y - 38], [12, y - 38], [18, y - 160], [0, y - 185], [-18, y - 160]];
      pen.fill(tie); pen.hatch(tie, { angle: 0.6, gap: 8 }); pen.line(tie, { w: 3, closed: true });
      pen.line(ellipse(0, y - 32, 14, 10, 10), { w: 3, closed: true });
      lapels(pen, d, 220); buttons(pen, 34, y - 200, 2); sideShade(pen, d);
      pen.line([[-d.sh.w * 0.62, y - 110], [-d.sh.w * 0.35, y - 110]], { w: 2.4 });             // poche
      pen.line([[-d.sh.w * 0.58, y - 110], [-d.sh.w * 0.52, y - 92], [-d.sh.w * 0.45, y - 110]], { w: 2, passes: 1 }); // pochette
    },
    details: (pen, d) => { pen.line([[-d.head.w * 0.25, d.head.y + d.head.h * 0.72], [d.head.w * 0.2, d.head.y + d.head.h * 0.76]], { w: 1.8, passes: 1 }); },
    hatY: 720 + 118 - 8, badge: [120, 450],
  },
  {
    id: 'ambassadrice', name: "L'Ambassadrice",
    head: { y: 728, w: 86, h: 112, n: 2.1, jaw: 0.74 }, sh: { y: 520, w: 205, slope: 14 }, neck: 26, ears: 0, nose: 'pointu', eyes: 'cils',
    hairStyle: 'hachures',
    back: (d) => [ellipse(0, d.head.y + d.head.h + 34, 50, 44, 30)],
    front: (d) => [[...ellipse(0, d.head.y + 6, d.head.w * 1.12, d.head.h * 1.06, 24, Math.PI * 1.02, -0.02).reverse().map(([x, y]) => [x, y] as P).reverse(),
      ...quad([d.head.w * 1.1, d.head.y + 6], [d.head.w * 0.4, d.head.y + d.head.h * 0.85], [-d.head.w * 0.1, d.head.y + d.head.h * 0.6], 8),
      ...quad([-d.head.w * 0.1, d.head.y + d.head.h * 0.6], [-d.head.w * 0.6, d.head.y + d.head.h * 0.75], [-d.head.w * 1.1, d.head.y + 6], 8)]],
    costume: (pen, d) => {
      const y = d.sh.y + d.sh.slope + 16;
      const neckline = quad([-d.neck - 40, y], [0, y - 120], [d.neck + 40, y], 14);
      pen.line(neckline, { w: 3 });
      for (let i = 1; i < 12; i++) { const p = quad([-d.neck - 16, y + 4], [0, y - 70], [d.neck + 16, y + 4], 12)[i]; pen.line(ellipse(p[0], p[1], 7, 7, 10), { w: 2, closed: true, passes: 1 }); }
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) pen.line(quad([s * (d.sh.w - 30 - k * 22), d.sh.y - 2], [s * (d.sh.w - 40 - k * 22), d.sh.y - 50], [s * (d.sh.w - 30 - k * 22), d.sh.y - 100]), { w: 2, passes: 1 });
      sideShade(pen, d);
    },
    details: (pen, d) => { pen.dot(d.head.w * 0.45, d.head.y - d.head.h * 0.3, 3.5); for (const s of [-1, 1]) pen.line(ellipse(s * d.head.w * 1.0, d.head.y - d.head.h * 0.3, 7, 12, 12), { w: 2, closed: true, passes: 1 }); },
    hatY: 728 + 112 + 62, badge: [110, 440],
  },
  {
    id: 'general', name: 'Le Général',
    head: { y: 714, w: 102, h: 112, n: 3.4, jaw: 0.96 }, sh: { y: 528, w: 248, slope: 4 }, neck: 42, ears: 24, nose: 'crochet', eyes: 'lourd',
    hairStyle: 'hachures',
    front: (d) => [[[-d.head.w * 0.98, d.head.y + d.head.h * 0.45], [-d.head.w * 0.96, d.head.y + d.head.h + 10], [d.head.w * 0.96, d.head.y + d.head.h + 10], [d.head.w * 0.98, d.head.y + d.head.h * 0.45], [d.head.w * 0.7, d.head.y + d.head.h * 0.62], [-d.head.w * 0.7, d.head.y + d.head.h * 0.62]]],
    costume: (pen, d) => {
      const y = d.sh.y + d.sh.slope + 14;
      const collar: P[] = [[-d.neck - 8, y + 34], [d.neck + 8, y + 34], [d.neck + 10, y - 6], [-d.neck - 10, y - 6]];
      pen.fill(collar); pen.hatch(collar, { angle: 0, gap: 6 }); pen.line(collar, { w: 3, closed: true });
      for (const s of [-1, 1]) {
        const ep: P[] = [[s * (d.neck + 50), d.sh.y + 6], [s * (d.sh.w - 6), d.sh.y - 8], [s * (d.sh.w - 4), d.sh.y - 40], [s * (d.neck + 52), d.sh.y - 24]];
        pen.fill(ep); pen.line(ep, { w: 3, closed: true });
        for (let k = 0; k < 7; k++) { const x = s * (d.neck + 70 + k * 18); pen.line([[x, d.sh.y - 30], [x + s * 2, d.sh.y - 62]], { w: 2.2, passes: 1 }); }
        buttons(pen, s * 46, y - 50, 4, 40);
      }
      pen.line([[0, y - 6], [0, -10]], { w: 2.4 });
      for (let k = 0; k < 3; k++) {
        const mx = -110 + k * 30, my = y - 120;
        const rib: P[] = [[mx - 10, my + 30], [mx + 10, my + 30], [mx + 10, my + 6], [mx - 10, my + 6]];
        pen.fill(rib); pen.hatch(rib, { angle: 1.57, gap: 5 }); pen.line(rib, { w: 2.2, closed: true, passes: 1 });
        const star = ellipse(mx, my - 8, 13, 13, 10); pen.fill(star); pen.line(star, { w: 2.4, closed: true });
      }
      sideShade(pen, d);
    },
    details: (pen, d) => { pen.line(quad([-26, d.head.y - d.head.h * 0.86], [0, d.head.y - d.head.h * 0.95], [26, d.head.y - d.head.h * 0.86], 6), { w: 2, passes: 1 }); },
    hatY: 714 + 112 + 10, badge: [-150, 440],
  },
  {
    id: 'roi', name: 'Le Vieux Roi',
    head: { y: 738, w: 90, h: 114, n: 2.2, jaw: 0.9 }, sh: { y: 520, w: 236, slope: 6 }, neck: 34, ears: 20, nose: 'long', eyes: 'lourd',
    hairStyle: 'blanc',
    back: (d) => [-1, 1].map((s) => [[s * d.head.w * 0.7, d.head.y + d.head.h * 0.7], [s * d.head.w * 1.35, d.head.y + d.head.h * 0.2], [s * d.head.w * 1.45, d.head.y - d.head.h * 0.9], [s * d.head.w * 1.2, d.sh.y - 10], [s * d.head.w * 0.8, d.head.y - d.head.h * 0.6]] as P[]),
    extra: (d) => [[...quad([-d.head.w * 0.85, d.head.y - d.head.h * 0.35], [-d.head.w * 0.8, d.head.y - d.head.h * 1.6], [0, d.sh.y - 90], 10), ...quad([0, d.sh.y - 90], [d.head.w * 0.8, d.head.y - d.head.h * 1.6], [d.head.w * 0.85, d.head.y - d.head.h * 0.35], 10), [d.head.w * 0.5, d.head.y - d.head.h * 0.72], [-d.head.w * 0.5, d.head.y - d.head.h * 0.72]]],
    costume: (pen, d) => {
      const band: P[] = [...quad([-d.sh.w + 10, d.sh.y - 50], [0, d.sh.y - 30], [d.sh.w - 10, d.sh.y - 50], 16), ...quad([d.sh.w - 6, d.sh.y - 110], [0, d.sh.y - 100], [-d.sh.w + 6, d.sh.y - 110], 16)];
      pen.line(band, { w: 3, closed: true });
      for (let k = 0; k < 14; k++) { const x = -d.sh.w + 40 + k * ((d.sh.w * 2 - 80) / 13), y = d.sh.y - 76 + (k % 2) * 14; pen.dot(x, y, 4, 7); }
      for (let k = 0; k < 5; k++) pen.line(quad([-180 + k * 90, d.sh.y - 115], [-170 + k * 90, d.sh.y - 180], [-185 + k * 90, -10]), { w: 2, passes: 1 });
      sideShade(pen, d);
    },
    details: (pen, d) => {
      const bd = d.extra!(d)[0]; pen.fill(bd);
      for (let k = 0; k < 16; k++) { const x = (pen.rand() - 0.5) * d.head.w * 1.4, y = d.head.y - d.head.h * (0.8 + pen.rand() * 0.9); pen.line(quad([x, y], [x + 6, y - 18], [x - 2, y - 34], 5), { w: 1.8, passes: 1 }); }
      pen.line(bd, { w: 3, closed: true });
      const A = anchors(d); pen.fill(ellipse(0, A.mouthY - 6, A.mouthW * 0.62, 26, 18));
      for (const s of [-1, 1]) pen.line(quad([0, A.noseY - 22], [s * 40, A.noseY - 30], [s * 62, A.mouthY - 2], 10), { w: 3.4 });
      for (let k = 0; k < 3; k++) pen.line([[-30 + k * 22, d.head.y + d.head.h * 0.55], [-22 + k * 22, d.head.y + d.head.h * 0.58]], { w: 1.6, passes: 1 });
    },
    hatY: 738 + 114 - 6, badge: [130, 380],
  },
  {
    id: 'comtesse', name: 'La Comtesse',
    head: { y: 724, w: 82, h: 106, n: 2, jaw: 0.7 }, sh: { y: 514, w: 200, slope: 16 }, neck: 24, ears: 0, nose: 'retrousse', eyes: 'cils',
    hairStyle: 'boucles',
    back: (d) => [bumpy(0, d.head.y + d.head.h * 0.2, d.head.w * 1.75, d.head.h * 1.3, 11, 0.12, 0, Math.PI * 2, 5)],
    costume: (pen, d) => {
      const y = d.sh.y + d.sh.slope + 10;
      for (let k = 0; k < 9; k++) { const x0 = -100 + k * 25; pen.line(ellipse(x0 + 12, y - 4, 13, 12, 8, Math.PI, Math.PI * 2), { w: 2.2, passes: 1 }); }
      pen.line(quad([-104, y - 4], [0, y - 120], [124, y - 4], 14), { w: 3 });
      const br = ellipse(0, y - 72, 14, 18, 14); pen.fill(br); pen.line(br, { w: 2.6, closed: true }); pen.dot(0, y - 72, 5);
      sideShade(pen, d);
    },
    details: (pen, d) => { pen.dot(-d.head.w * 0.4, d.head.y - d.head.h * 0.36, 3.2); },
    hatY: 724 + 106 * 1.48, badge: [120, 430],
  },
  {
    id: 'espion', name: "L'Espion",
    head: { y: 716, w: 80, h: 124, n: 2.3, jaw: 0.68 }, sh: { y: 520, w: 214, slope: 8 }, neck: 26, ears: 18, nose: 'pointu', eyes: 'lourd',
    hairStyle: 'hachures',
    front: (d) => [slick(d)],
    extraHatch: true,
    extra: (d) => [-1, 1].map((s) => [[s * (d.neck + 2), d.sh.y - 10], [s * (d.neck + 6), d.head.y - d.head.h * 0.45], [s * (d.neck + 70), d.head.y - d.head.h * 0.62], [s * (d.neck + 110), d.sh.y + 10]] as P[]),
    costume: (pen, d) => {
      lapels(pen, d, 260, 70);
      pen.line([[-d.neck - 10, d.sh.y - 30], [d.neck + 10, d.sh.y - 30]], { w: 2.4 });
      buttons(pen, -40, d.sh.y - 140, 3, 46); buttons(pen, 40, d.sh.y - 140, 3, 46);
      sideShade(pen, d);
    },
    details: (pen, d) => { for (let k = 0; k < 26; k++) { const x = (pen.rand() - 0.5) * d.head.w * 1.1, y = d.head.y - d.head.h * (0.65 + pen.rand() * 0.25); pen.dot(x, y, 1.5); } },
    hatY: 716 + 124 + 4, badge: [-120, 420],
  },
  {
    id: 'attache', name: "Le Jeune Attaché",
    head: { y: 708, w: 100, h: 104, n: 2, jaw: 0.95 }, sh: { y: 508, w: 198, slope: 10 }, neck: 30, ears: 30, nose: 'retrousse', eyes: 'ovale',
    hairStyle: 'boucles',
    front: (d) => [bumpy(0, d.head.y + d.head.h * 0.72, d.head.w * 1.05, d.head.h * 0.48, 7, 0.16, -0.25, Math.PI + 0.25, 9)],
    costume: (pen, d) => {
      const y = d.sh.y + d.sh.slope + 14;
      const bow: P[] = [[0, y - 24], [-34, y - 6], [-34, y - 46], [0, y - 28], [34, y - 46], [34, y - 6]];
      pen.fill(bow); pen.hatch(bow, { gap: 6 }); pen.line(bow, { w: 3, closed: true });
      pen.line([[-d.neck - 4, y], [-60, y - 90], [0, y - 170], [60, y - 90], [d.neck + 4, y]], { w: 3 });
      buttons(pen, 0, y - 80, 3, 30);
      lapels(pen, d, 200, 64); sideShade(pen, d);
    },
    details: (pen, d) => { for (const s of [-1, 1]) for (let k = 0; k < 5; k++) pen.dot(s * (d.head.w * 0.42 + (k % 3) * 9), d.head.y - d.head.h * (0.18 + (k * 0.07)), 2.2); },
    hatY: 708 + 104 + 26, badge: [110, 420],
  },
  {
    id: 'amiral', name: "L'Amiral",
    head: { y: 716, w: 98, h: 114, n: 2.3, jaw: 0.95 }, sh: { y: 524, w: 240, slope: 6 }, neck: 38, ears: 22, nose: 'rond', eyes: 'lourd',
    hairStyle: 'blanc',
    extra: (d) => [[...quad([-d.head.w * 0.95, d.head.y - d.head.h * 0.05], [-d.head.w * 1.05, d.head.y - d.head.h * 1.35], [0, d.head.y - d.head.h * 1.45], 10), ...quad([0, d.head.y - d.head.h * 1.45], [d.head.w * 1.05, d.head.y - d.head.h * 1.35], [d.head.w * 0.95, d.head.y - d.head.h * 0.05], 10), [d.head.w * 0.6, d.head.y - d.head.h * 0.62], [-d.head.w * 0.6, d.head.y - d.head.h * 0.62]]],
    front: (d) => [slick(d, 0.3)],
    costume: (pen, d) => {
      lapels(pen, d, 240, 60);
      for (const s of [-1, 1]) { buttons(pen, s * 52, d.sh.y - 60, 4, 38); for (let k = 0; k < 3; k++) pen.line([[s * (d.sh.w - 70), d.sh.y - 150 - k * 14], [s * (d.sh.w - 20), d.sh.y - 150 - k * 14]], { w: 3, passes: 1 }); }
      const anc = (x: number, y: number) => { pen.line([[x, y + 22], [x, y - 22]], { w: 2.6, passes: 1 }); pen.line(quad([x - 16, y - 10], [x, y - 30], [x + 16, y - 10], 6), { w: 2.6, passes: 1 }); pen.line([[x - 10, y + 14], [x + 10, y + 14]], { w: 2.6, passes: 1 }); };
      anc(-d.neck - 40, d.sh.y - 2); anc(d.neck + 40, d.sh.y - 2);
      sideShade(pen, d);
    },
    details: (pen, d) => {
      const bd = d.extra!(d)[0]; pen.fill(bd); pen.curls(bd, 50, 9); pen.line(bd, { w: 3, closed: true });
      const A = anchors(d); pen.fill(ellipse(0, A.mouthY - 4, A.mouthW * 0.64, 28, 18));
    },
    hatY: 716 + 114 + 4, badge: [-140, 430],
  },
  {
    id: 'baronne', name: 'La Baronne',
    head: { y: 722, w: 88, h: 108, n: 2.1, jaw: 0.8 }, sh: { y: 512, w: 210, slope: 18 }, neck: 26, ears: 0, nose: 'crochet', eyes: 'ovale',
    hairStyle: 'blanc',
    back: (d) => [bumpy(0, d.head.y + d.head.h * 0.55, d.head.w * 1.25, d.head.h * 0.85, 9, 0.1, -0.3, Math.PI + 0.3, 4), ellipse(0, d.head.y + d.head.h + 40, 44, 36, 24)],
    costume: (pen, d) => {
      const shawl: P[] = [[-d.sh.w + 20, d.sh.y - 40], [-d.neck - 10, d.sh.y + d.sh.slope + 6], [0, d.sh.y - 40], [d.neck + 10, d.sh.y + d.sh.slope + 6], [d.sh.w - 20, d.sh.y - 40], [d.sh.w - 40, d.sh.y - 120], [0, d.sh.y - 170], [-d.sh.w + 40, d.sh.y - 120]];
      pen.fill(shawl); pen.hatch(shawl, { angle: 0.7, gap: 12, alpha: 0.45 }); pen.hatch(shawl, { angle: -0.7, gap: 12, alpha: 0.45 }); pen.line(shawl, { w: 3, closed: true });
      const br = ellipse(0, d.sh.y - 60, 16, 16, 14); pen.fill(br); pen.line(br, { w: 2.6, closed: true }); pen.dot(0, d.sh.y - 60, 6);
    },
    details: (pen, d) => {
      const A = anchors(d);
      for (const s of [-1, 1]) pen.line(ellipse(s * A.eyeDX, A.eyeY, A.eyeR * 1.7, A.eyeR * 1.7, 20), { w: 2.4, closed: true, passes: 1 });
      pen.line([[-A.eyeDX + A.eyeR * 1.7, A.eyeY], [A.eyeDX - A.eyeR * 1.7, A.eyeY]], { w: 2.4, passes: 1 });
      pen.line(quad([A.eyeDX + A.eyeR * 1.7, A.eyeY], [d.head.w * 1.1, d.head.y - d.head.h * 0.9], [d.head.w * 0.3, d.sh.y - 30], 12), { w: 1.6, passes: 1 });
      for (let k = 0; k < 3; k++) pen.line([[-d.head.w * 0.5 + k * 8, A.mouthY + 4 - k * 6], [-d.head.w * 0.4 + k * 8, A.mouthY - 2 - k * 6]], { w: 1.6, passes: 1 });
    },
    hatY: 722 + 108 + 56, badge: [-120, 400],
  },
  {
    id: 'banquier', name: 'Le Banquier',
    head: { y: 700, w: 118, h: 104, n: 2, jaw: 1.08 }, sh: { y: 505, w: 262, slope: 0 }, neck: 50, ears: 20, nose: 'rond', eyes: 'point',
    hairStyle: 'hachures',
    front: (d) => [slick(d, 0)],
    costume: (pen, d) => {
      const y = d.sh.y + d.sh.slope + 14;
      pen.line([[-d.neck, y], [0, y - 36], [d.neck, y]], { w: 3 });
      const vest: P[] = [[-70, y - 30], [0, y - 70], [70, y - 30], [90, -10], [-90, -10]];
      pen.line(vest.slice(0, 4), { w: 3 }); pen.line([vest[0], vest[4]], { w: 3 });
      buttons(pen, 0, y - 100, 4, 34);
      pen.line(quad([0, y - 134], [60, y - 190], [100, y - 140], 12), { w: 2, passes: 1 });
      pen.dot(100, y - 140, 8);
      pen.line([[-34, y - 30], [34, y - 30], [0, y - 2], [-34, y - 30]], { w: 2.6, closed: true });
      lapels(pen, d, 240, 80); sideShade(pen, d);
    },
    details: (pen, d) => {
      pen.line(quad([-d.head.w * 0.55, d.head.y - d.head.h * 0.82], [0, d.head.y - d.head.h * 1.02], [d.head.w * 0.55, d.head.y - d.head.h * 0.82], 10), { w: 2.4, passes: 1 });
      for (const s of [-1, 1]) pen.line(ellipse(s * d.head.w * 0.62, d.head.y - d.head.h * 0.35, 16, 10, 10, 0, Math.PI), { w: 1.6, passes: 1 });
    },
    hatY: 700 + 104 + 6, badge: [150, 420],
  },
  {
    id: 'savant', name: 'Le Savant',
    head: { y: 712, w: 92, h: 118, n: 2.2, jaw: 0.82 }, sh: { y: 512, w: 215, slope: 8 }, neck: 30, ears: 22, nose: 'long', eyes: 'ovale',
    hairStyle: 'blanc',
    back: (d) => [bumpy(0, d.head.y + d.head.h * 0.35, d.head.w * 1.65, d.head.h * 1.05, 13, 0.3, -0.25, Math.PI + 0.25, 8)],
    costume: (pen, d) => {
      const y = d.sh.y + d.sh.slope + 14;
      const bow: P[] = [[0, y - 24], [-26, y - 10], [-26, y - 40], [0, y - 27], [26, y - 40], [26, y - 10]];
      pen.fill(bow); pen.line(bow, { w: 2.8, closed: true });
      lapels(pen, d, 260, 50);
      for (let k = 0; k < 3; k++) pen.line([[-d.sh.w * 0.55 + k * 12, d.sh.y - 110], [-d.sh.w * 0.55 + k * 12 + 4, d.sh.y - 60]], { w: 2.4, passes: 1 });
      sideShade(pen, d);
    },
    details: (pen, d) => {
      const A = anchors(d);
      for (const s of [-1, 1]) pen.line(quad([s * (A.eyeDX - 26), A.browY + 4], [s * A.eyeDX, A.browY + 30], [s * (A.eyeDX + 30), A.browY + 6], 8), { w: 2, passes: 1 });
      for (let k = 0; k < 4; k++) pen.line([[-40 + k * 26, d.head.y + d.head.h * 0.6], [-32 + k * 26, d.head.y + d.head.h * 0.64]], { w: 1.6, passes: 1 });
    },
    hatY: 712 + 118 * 1.25, badge: [120, 410],
  },
  {
    id: 'reporter', name: 'La Reporter',
    head: { y: 724, w: 84, h: 104, n: 2.1, jaw: 0.78 }, sh: { y: 512, w: 200, slope: 12 }, neck: 25, ears: 0, nose: 'retrousse', eyes: 'ovale',
    hairStyle: 'hachures',
    back: (d) => [[...headPts(d, 14).filter(([, py]) => py > d.head.y - d.head.h * 0.35).sort((a, b) => b[0] - a[0]), [-d.head.w * 1.2, d.head.y - d.head.h * 0.45], [d.head.w * 1.2, d.head.y - d.head.h * 0.45]].map((p, i, a) => i === a.length - 1 ? p : p) as P[]],
    front: (d) => [[...headPts(d, 6).filter(([, py]) => py > d.head.y + d.head.h * 0.35).sort((a, b) => b[0] - a[0]), ...quad([-d.head.w * 1.02, d.head.y + d.head.h * 0.35], [-d.head.w * 0.2, d.head.y + d.head.h * 0.2], [d.head.w * 0.6, d.head.y + d.head.h * 0.55], 8), [d.head.w * 1.02, d.head.y + d.head.h * 0.4]]],
    costume: (pen, d) => {
      const y = d.sh.y + d.sh.slope + 14;
      const scarf: P[] = [[-d.neck - 18, y + 4], [d.neck + 18, y + 4], [d.neck + 22, y - 30], [-d.neck - 22, y - 30]];
      pen.fill(scarf); pen.hatch(scarf, { angle: 1.57, gap: 10 }); pen.line(scarf, { w: 3, closed: true });
      const tail: P[] = [[d.neck - 4, y - 30], [d.neck + 22, y - 30], [d.neck + 34, y - 150], [d.neck + 8, y - 150]];
      pen.fill(tail); pen.hatch(tail, { angle: 1.57, gap: 10 }); pen.line(tail, { w: 3, closed: true });
      lapels(pen, d, 220, 46);
      const pad: P[] = [[-d.sh.w * 0.62, d.sh.y - 100], [-d.sh.w * 0.3, d.sh.y - 100], [-d.sh.w * 0.3, d.sh.y - 170], [-d.sh.w * 0.62, d.sh.y - 170]];
      pen.line(pad, { w: 2.4, closed: true, passes: 1 }); for (let k = 0; k < 3; k++) pen.line([[-d.sh.w * 0.58, d.sh.y - 120 - k * 16], [-d.sh.w * 0.34, d.sh.y - 120 - k * 16]], { w: 1.4, passes: 1 });
      pen.line([[-d.sh.w * 0.25, d.sh.y - 90], [-d.sh.w * 0.2, d.sh.y - 175]], { w: 3, passes: 1 });
      sideShade(pen, d);
    },
    details: (pen, d) => { for (const s of [-1, 1]) for (let k = 0; k < 4; k++) pen.dot(s * (d.head.w * 0.4 + (k % 2) * 10), d.head.y - d.head.h * (0.2 + k * 0.06), 2); },
    hatY: 724 + 104 + 10, badge: [120, 420],
  },
];

// cou plus court : on remonte les épaules (et le badge) de tous les personnages
export const CHARACTERS: CharDef[] = DEFS.map((d) => ({ ...d, sh: { ...d.sh, y: d.sh.y + 38 }, badge: [d.badge[0], d.badge[1] + 30] as P }));
