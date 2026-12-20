// La découpe : un carton épais (tranche ondulée visible) sur lequel est collée une feuille de la même forme, dessinée au stylo.
import * as THREE from 'three';
import { Pen, S, CW, rng, paperCanvas, type P } from './sketch';
import { type StickerDef, drawSticker, bbox } from './stickers';
import { bodyPts } from './characters';
import { type CharDef, type Face, silhouette, drawCharacter } from './characters';

export const THICK = 0.03;      // épaisseur du carton (m)
const MARGIN = 7;               // débord du carton autour de la feuille (unités de conception)

export function kraftTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!; const r = rng(11);
  g.fillStyle = '#b98a57'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(80,50,20,0.10)' : 'rgba(255,230,190,0.10)'; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1); }
  for (let x = 0; x < 256; x += 8) { g.fillStyle = 'rgba(90,60,30,0.06)'; g.fillRect(x, 0, 3, 256); }   // cannelures vues par transparence
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}
/** Tranche du carton ondulé : deux couvertures et la vague entre les deux. Une période par répétition. */
export function fluteTexture(depth = THICK) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4a3018'; g.fillRect(0, 0, 64, 64);               // creux sombres
  g.fillStyle = '#c4935e'; g.fillRect(0, 0, 64, 9); g.fillRect(0, 55, 64, 9);  // couvertures
  g.strokeStyle = '#b07f4b'; g.lineWidth = 6; g.beginPath();
  for (let x = 0; x <= 64; x++) { const y = 32 + 21 * Math.sin((x / 64) * Math.PI * 2); if (x) g.lineTo(x, y); else g.moveTo(x, y); }
  g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 0.009, 1 / depth);
  return t;
}

/** Décale un polygone vers l'extérieur (bord découpé à la main, un peu irrégulier). */
export function offset(pts: P[], m: number, seed: number): P[] {
  const r = rng(seed);
  let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sgn = area > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx = (nx / l) * sgn; ny = (ny / l) * sgn;
    const k = m + (r() - 0.5) * 3;
    return [p[0] + nx * k, p[1] + ny * k] as P;
  });
}
export const toShape = (pts: P[]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * S, y * S)));

export class Cutout {
  /** pivot au pied de la découpe (sous le bureau) */
  root = new THREE.Group();
  /** tout ce qui bouge avec le carton : carton, feuille, badge, accessoires */
  board = new THREE.Group();
  /** accroches pour les accessoires */
  slots = { badge: new THREE.Group() };
  def!: CharDef;
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private base = paperCanvas();
  private tex: THREE.CanvasTexture;
  /** pièces de la découpe */
  pieces = new THREE.Group();
  /** feuille transparente autour du personnage : on peut y poser des accessoires à côté de lui */
  sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0, depthWrite: false }));
  private sheetEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineDashedMaterial({ color: '#f3ead8', dashSize: 0.03, gapSize: 0.02, transparent: true, opacity: 0.8 }));
  private mats: { cap: THREE.Material; side: THREE.Material; paper: THREE.Material };
  private lastKey = '';

  constructor() {
    this.canvas.width = this.canvas.height = CW;
    this.g = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.mats = {
      cap: new THREE.MeshStandardMaterial({ map: kraftTexture(), roughness: 0.95 }),
      side: new THREE.MeshStandardMaterial({ map: fluteTexture(), roughness: 1 }),
      paper: new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.92 }),
    };
    this.root.add(this.board);
    this.board.add(this.pieces, this.sheet, this.sheetEdge);
    this.sheet.renderOrder = 5;
    this.showSheet(false);
    for (const s of Object.values(this.slots)) this.board.add(s);
  }

  setCharacter(def: CharDef) {
    this.def = def;
    this.pieces.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
    this.pieces.clear();
    silhouette(def).forEach((poly, i) => {
      // carton : un peu plus grand que la feuille
      const card = new THREE.ExtrudeGeometry(toShape(offset(poly, MARGIN, 17 + i)), { depth: THICK, bevelEnabled: false, curveSegments: 4 });
      card.translate(0, 0, -THICK / 2);
      const cm = new THREE.Mesh(card, [this.mats.cap, this.mats.side]); cm.castShadow = cm.receiveShadow = true;
      // feuille : même forme, collée devant ; les UV suivent le repère de conception
      const paper = new THREE.ShapeGeometry(toShape(poly), 6);
      const pos = paper.attributes.position, uv = paper.attributes.uv;
      for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) / (1000 * S) + 0.5, pos.getY(k) / (1000 * S));
      paper.translate(0, 0, THICK / 2 + 0.0015 + i * 0.00002);
      const pm = new THREE.Mesh(paper, this.mats.paper); pm.receiveShadow = true;
      this.pieces.add(cm, pm);
    });
    // accroches (unités monde, repère du carton)
    // feuille : déborde largement du personnage sur les côtés et au-dessus
    const half = Math.max(...bodyPts(def).map(([x]) => Math.abs(x))) + 170;
    const W = half * 2 * S, y0 = 260 * S, y1 = 1030 * S;
    for (const o of [this.sheet, this.sheetEdge]) { o.scale.set(W, y1 - y0, 1); o.position.set(0, (y0 + y1) / 2, THICK / 2 + 0.0001); }
    this.sheetEdge.computeLineDistances();
    this.sheetEdge.scale.z = 1;
    const z = THICK / 2;
    this.slots.badge.position.set(def.badge[0] * S, def.badge[1] * S, z + 0.006);
    this.lastKey = '';
  }

  /** Redessine la feuille seulement si l'image change (expression, bouche, tremblé). */
  /** la feuille transparente n'apparaît (à peine) que pendant qu'on pose un accessoire */
  showSheet(on: boolean) { (this.sheet.material as THREE.MeshBasicMaterial).opacity = on ? 0.06 : 0; this.sheetEdge.visible = on; }
  draw(face: Face, boil: number, t: number) {
    const key = `${this.def.id}|${face.emo}|${face.mouth}|${face.blink}|${face.look.toFixed(1)}|${boil}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const g = this.g;
    g.drawImage(this.base, 0, 0);
    const pen = new Pen(g, 1000 + boil * 7919);
    pen.paper = g.createPattern(this.base, 'no-repeat')!;
    drawCharacter(pen, this.def, face, t);
    this.tex.needsUpdate = true;
  }
}

// ---------- accessoires en carton ----------
export const ST_THICK = 0.007;   // carton plus fin que celui du personnage
const ST_MARGIN = 5;
let stMats: { cap: THREE.Material; side: THREE.Material } | null = null;
let paperBase: HTMLCanvasElement | null = null;

/** Un accessoire : petit carton découpé + feuille dessinée, posé à plat sur le personnage. */
export class StickerMesh {
  group = new THREE.Group();
  private canvas = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private frame: { ox: number; oy: number; k: number };
  paperMat: THREE.MeshStandardMaterial;
  private lastBoil = -1;
  constructor(public def: StickerDef, public color?: string) {
    stMats ??= { cap: new THREE.MeshStandardMaterial({ map: kraftTexture(), roughness: 0.95 }), side: new THREE.MeshStandardMaterial({ map: fluteTexture(ST_THICK), roughness: 1 }) };
    paperBase ??= paperCanvas();
    const b = bbox(def), m = 14;
    const x0 = b.x0 - m, y0 = b.y0 - m, W = b.x1 - b.x0 + 2 * m, H = b.y1 - b.y0 + 2 * m;
    const k = Math.min(2.6, 512 / Math.max(W, H));
    this.frame = { ox: -x0, oy: b.y1 + m, k };
    this.canvas.width = Math.ceil(W * k); this.canvas.height = Math.ceil(H * k);
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.paperMat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.92 });
    def.polys.forEach((poly, i) => {
      const card = new THREE.ExtrudeGeometry(toShape(offset(poly, ST_MARGIN, 31 + i)), { depth: ST_THICK, bevelEnabled: false, curveSegments: 4 });
      const cm = new THREE.Mesh(card, [stMats!.cap, stMats!.side]); cm.castShadow = cm.receiveShadow = true;
      const paper = new THREE.ShapeGeometry(toShape(poly), 6);
      const pos = paper.attributes.position, uv = paper.attributes.uv;
      for (let j = 0; j < pos.count; j++) uv.setXY(j, (pos.getX(j) / S - x0) / W, (pos.getY(j) / S - y0) / H);
      paper.translate(0, 0, ST_THICK + 0.0008 + i * 0.00002);
      const pm = new THREE.Mesh(paper, this.paperMat);
      this.group.add(cm, pm);
    });
    this.draw(0);
  }
  draw(boil: number) {
    if (boil === this.lastBoil) return;
    this.lastBoil = boil;
    const g = this.canvas.getContext('2d')!;
    g.drawImage(paperBase!, 0, 0);
    const pen = new Pen(g, 500 + boil * 7919 + this.def.id.length * 31, this.frame);
    pen.paper = g.createPattern(paperBase!, 'repeat')!;
    drawSticker(pen, this.def, this.color);
    this.tex.needsUpdate = true;
  }
  setColor(c: string) { if (c !== this.color) { this.color = c; const b = this.lastBoil; this.lastBoil = -1; this.draw(Math.max(0, b)); } }
  setSelected(on: boolean) { this.paperMat.emissive.set(on ? '#3a2a00' : '#000000'); }
  dispose() { this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); this.tex.dispose(); this.paperMat.dispose(); }
}

/** Vignette dessinée pour la boîte à accessoires (bord de carton + feuille). */
export function stickerThumb(def: StickerDef, color?: string, size = 76) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2;
  const g = c.getContext('2d')!;
  const b = bbox(def), m = 16, W = Math.max(b.x1 - b.x0, b.y1 - b.y0) + 2 * m;
  const k = (size * 2) / W;
  const fr = { ox: -(b.x0 + b.x1) / 2 + W / 2, oy: (b.y0 + b.y1) / 2 + W / 2, k };
  const pen = new Pen(g, 3, fr);
  for (const p of def.polys) pen.fill(offset(p, ST_MARGIN, 1), '#b98a57');
  pen.paper = '#f6f0e1';
  drawSticker(pen, def, color);
  return c.toDataURL();
}
