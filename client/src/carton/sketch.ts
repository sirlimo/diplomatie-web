// Outils de dessin « croquis au stylo noir » sur un canevas.
// Le personnage est dessiné dans un repère de conception : x de -500 à 500, y de 0 (bas) à 1000 (haut).
// Les traits tremblent un peu et ce tremblement change à chaque image (« boil » des dessins animés faits main).

export type P = [number, number];
/** Conception → monde : 1 unité = 2 mm. */
export const S = 0.002;
export const CW = 1024;
export const cx = (x: number) => ((x + 500) * CW) / 1000;
export const cy = (y: number) => ((1000 - y) * CW) / 1000;
export const INK = '#151515';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ellipse(x: number, y: number, rx: number, ry: number, n = 36, a0 = 0, a1 = Math.PI * 2): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([x + rx * Math.cos(a), y + ry * Math.sin(a)]); }
  return out;
}
/** Courbe de Bézier quadratique échantillonnée. */
export function quad(a: P, c: P, b: P, n = 16): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  return out;
}
/** Contour bosselé (cheveux frisés, nuages) autour d'une ellipse. */
export function bumpy(x: number, y: number, rx: number, ry: number, bumps: number, depth: number, a0 = 0, a1 = Math.PI * 2, seed = 1): P[] {
  const r = rng(seed), out: P[] = [];
  const n = bumps * 8;
  const ph = r() * 6;
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const k = 1 + depth * Math.abs(Math.sin((i / 8) * Math.PI + ph * 0)) - depth * 0.5;
    out.push([x + rx * k * Math.cos(a), y + ry * k * Math.sin(a)]);
  }
  return out;
}
/** Ajoute des points le long des segments : le lissage du trait garde alors les angles nets. */
export function densify(pts: P[], step: number, closed: boolean): P[] {
  const out: P[] = [];
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}
export const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [-x, y] as P).reverse();

/** Passage du repère de conception au canevas : X = (x + ox) * k, Y = (oy - y) * k */
export interface Frame { ox: number; oy: number; k: number }
export const CHAR_FRAME: Frame = { ox: 500, oy: 1000, k: CW / 1000 };

export class Pen {
  private r: () => number;
  /** motif de papier : sert à « effacer » (remplir avec le papier) */
  paper: CanvasPattern | string = '#f5efe0';
  constructor(public g: CanvasRenderingContext2D, seed: number, public fr: Frame = CHAR_FRAME) { this.r = rng(seed); }
  /** épaisseur des traits identique quelle que soit la résolution du canevas */
  get u() { return this.fr.k / CHAR_FRAME.k; }
  X(x: number) { return (x + this.fr.ox) * this.fr.k; }
  Y(y: number) { return (this.fr.oy - y) * this.fr.k; }
  rand() { return this.r(); }
  private wobbled(pts: P[], wob: number): P[] {
    // tremblement basse fréquence + un peu de bruit : un trait de stylo, pas une ligne de règle
    const f = 0.25 + this.r() * 0.35, p1 = this.r() * 7, p2 = this.r() * 7;
    return pts.map(([x, y], i) => [
      this.X(x) + wob * Math.sin(i * f + p1) + (this.r() - 0.5) * wob * 0.4,
      this.Y(y) + wob * Math.cos(i * f * 1.3 + p2) + (this.r() - 0.5) * wob * 0.4,
    ] as P);
  }
  private path(q: P[], closed: boolean) {
    const g = this.g;
    g.beginPath(); g.moveTo(q[0][0], q[0][1]);
    if (q.length === 2) { g.lineTo(q[1][0], q[1][1]); }
    for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
    if (q.length > 2) g.lineTo(q[q.length - 1][0], q[q.length - 1][1]);
    if (closed) g.closePath();
  }
  /** Trait au stylo : un passage franc et un second plus léger, légèrement décalé. */
  line(pts: P[], o: { w?: number; wob?: number; closed?: boolean; passes?: number; color?: string } = {}) {
    const { w = 3, wob = 1.6, closed = false, passes = 2, color = INK } = o;
    const g = this.g;
    g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let p = 0; p < passes; p++) {
      const d = densify(pts, 6, closed);
      const q = this.wobbled(closed ? [...d, d[0], d[1] ?? d[0]] : d, wob * this.u * (p ? 1.6 : 1));
      g.globalAlpha = p ? 0.4 : 0.95;
      g.lineWidth = w * this.u * (p ? 0.55 : 1);
      this.path(q, false);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  fill(pts: P[], color: string | CanvasPattern = this.paper) {
    const g = this.g;
    g.fillStyle = color;
    this.path(densify(pts, 6, true).map(([x, y]) => [this.X(x), this.Y(y)] as P), true);
    g.fill();
  }
  /** Lavis de crayon de couleur (remplissage translucide) */
  wash(pts: P[], color: string, alpha: number) { this.g.globalAlpha = alpha; this.fill(pts, color); this.g.globalAlpha = 1; }
  /** Ellipse remplie (yeux, boutons…) */
  dot(x: number, y: number, r: number, ry = r, color = INK) { this.fill(ellipse(x, y, r, ry, 18), color); }
  /** Hachures parallèles limitées à un polygone (et éventuellement à un second). */
  hatch(pts: P[], o: { angle?: number; gap?: number; w?: number; clip2?: P[]; alpha?: number; color?: string } = {}) {
    const { angle = -0.8, gap = 9, w = 1.6, clip2, alpha = 0.75, color = INK } = o;
    const g = this.g;
    g.save();
    this.path(densify(pts, 6, true).map(([x, y]) => [this.X(x), this.Y(y)] as P), true); g.clip();
    if (clip2) { this.path(densify(clip2, 6, true).map(([x, y]) => [this.X(x), this.Y(y)] as P), true); g.clip(); }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const ca = Math.cos(angle), sa = Math.sin(angle), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + 10;
    g.strokeStyle = color; g.lineWidth = w * this.u; g.globalAlpha = alpha; g.lineCap = 'round';
    for (let d = -R; d <= R; d += gap * (0.8 + this.r() * 0.4)) {
      const a: P = [mx + ca * -R - sa * d, my + sa * -R + ca * d], b: P = [mx + ca * R - sa * d, my + sa * R + ca * d];
      g.beginPath();
      g.moveTo(this.X(a[0]) + (this.r() - 0.5) * 3, this.Y(a[1]) + (this.r() - 0.5) * 3);
      g.lineTo(this.X(b[0]) + (this.r() - 0.5) * 3, this.Y(b[1]) + (this.r() - 0.5) * 3);
      g.stroke();
    }
    g.restore(); g.globalAlpha = 1;
  }
  /** Gribouillis de boucles (cheveux frisés) à l'intérieur d'un polygone. */
  curls(pts: P[], n: number, size: number) {
    const g = this.g;
    g.save();
    this.path(densify(pts, 6, true).map(([x, y]) => [this.X(x), this.Y(y)] as P), true); g.clip();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    g.restore();
    const path = new Path2D(); const q = pts.map(([x, y]) => [this.X(x), this.Y(y)]);
    path.moveTo(q[0][0], q[0][1]); for (const p of q) path.lineTo(p[0], p[1]); path.closePath();
    for (let i = 0; i < n; i++) {
      const x = x0 + this.r() * (x1 - x0), y = y0 + this.r() * (y1 - y0);
      if (!g.isPointInPath(path, this.X(x), this.Y(y))) continue;
      const s = size * (0.7 + this.r() * 0.6), a0 = this.r() * 6;
      this.line(ellipse(x, y, s, s * 0.85, 9, a0, a0 + Math.PI * 1.6), { w: 2, wob: 0.8, passes: 1 });
    }
  }
}

/** Fond de papier à dessin (grain léger), calculé une fois. */
export function paperCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = CW;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6f0e1'; g.fillRect(0, 0, CW, CW);
  const r = rng(7);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(120,100,70,0.06)' : 'rgba(255,255,255,0.25)';
    g.fillRect(r() * CW, r() * CW, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(150,120,80,0.035)'; g.beginPath(); g.arc(r() * CW, r() * CW, 20 + r() * 80, 0, 7); g.fill(); }
  return c;
}
