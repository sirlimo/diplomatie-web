// Tuiles de terre en relief : surface continue d'un territoire à l'autre, d'après l'altitude réelle.
import Delaunator from 'delaunator';
import { createContext } from 'react';
import * as THREE from 'three';
import { SEA_H, terrainH, type Ring } from '@diplo/shared';

/** Échelle du relief en cours (sert de dépendance pour reconstruire ce qui suit le sol). */
export const ReliefK = createContext(0.35);

/** Pas d'échantillonnage des bords et de l'intérieur (unités monde). */
const EDGE_STEP = 0.1;
const GRID_STEP = 0.15;

/** Découpe chaque côté en segments réguliers. Les deux territoires qui partagent une frontière
 *  obtiennent exactement les mêmes points, donc des hauteurs identiques : pas de marche ni de fente. */
export function densify(ring: Ring, step = EDGE_STEP): Ring {
  const out: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPoly = (x: number, y: number, poly: Ring[]) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h));

interface Mesh2D { pts: Float64Array; tris: number[]; walls: [number, number][] }
const cache = new Map<string, Mesh2D>();

/** Triangulation 2D d'un ensemble de polygones (bords densifiés + grille intérieure). */
function mesh2D(key: string, polys: Ring[][]): Mesh2D {
  const hit = cache.get(key);
  if (hit) return hit;
  const pts: number[] = [], tris: number[] = [], walls: [number, number][] = [];
  for (const poly of polys) {
    const base = pts.length / 2;
    const rings = poly.map((r) => densify(r));
    const local: number[] = [];
    // bords
    const hash = new Map<string, [number, number][]>();
    const cell = (x: number, y: number) => `${Math.floor(x / 0.1)},${Math.floor(y / 0.1)}`;
    for (const r of rings) {
      const start = local.length / 2;
      r.forEach(([x, y], i) => {
        local.push(x, y);
        walls.push([base + start + i, base + start + ((i + 1) % r.length)]);
        const c = cell(x, y);
        (hash.get(c) ?? hash.set(c, []).get(c)!).push([x, y]);
      });
    }
    const nearEdge = (x: number, y: number) => {
      const cx = Math.floor(x / 0.1), cy = Math.floor(y / 0.1);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const [px, py] of hash.get(`${cx + i},${cy + j}`) ?? []) if (Math.hypot(px - x, py - y) < 0.07) return true;
      }
      return false;
    };
    // intérieur : grille alignée sur le monde
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of poly[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let gx = Math.ceil(x0 / GRID_STEP) * GRID_STEP; gx < x1; gx += GRID_STEP) {
      for (let gy = Math.ceil(y0 / GRID_STEP) * GRID_STEP; gy < y1; gy += GRID_STEP) {
        if (inPoly(gx, gy, poly) && !nearEdge(gx, gy)) local.push(gx, gy);
      }
    }
    const d = new Delaunator(local);
    for (let t = 0; t < d.triangles.length; t += 3) {
      const a = d.triangles[t], b = d.triangles[t + 1], c = d.triangles[t + 2];
      const cx = (local[a * 2] + local[b * 2] + local[c * 2]) / 3, cy = (local[a * 2 + 1] + local[b * 2 + 1] + local[c * 2 + 1]) / 3;
      if (inPoly(cx, cy, poly)) tris.push(base + a, base + b, base + c);
    }
    pts.push(...local);
  }
  const m = { pts: Float64Array.from(pts), tris, walls };
  cache.set(key, m);
  return m;
}

/** Géométrie en relief (dessus + flancs jusqu'au fond) pour l'échelle de relief courante. */
export function reliefGeometry(key: string, polys: Ring[][]): THREE.BufferGeometry {
  const { pts, tris, walls } = mesh2D(key, polys);
  const n = pts.length / 2;
  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = terrainH(pts[i * 2], -pts[i * 2 + 1]);
  const pos: number[] = [];
  const P = (i: number, y = h[i]) => pos.push(pts[i * 2], y, -pts[i * 2 + 1]);
  for (let t = 0; t < tris.length; t += 3) {
    let a = tris[t], b = tris[t + 1], c = tris[t + 2];
    // normale vers le haut
    const ny = (-pts[b * 2 + 1] + pts[a * 2 + 1]) * (pts[c * 2] - pts[a * 2]) - (pts[b * 2] - pts[a * 2]) * (-pts[c * 2 + 1] + pts[a * 2 + 1]);
    if (ny < 0) [b, c] = [c, b];
    P(a); P(b); P(c);
  }
  for (const [a, b] of walls) {
    P(a); P(a, 0); P(b);
    P(b); P(a, 0); P(b, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Points d'un contour posés sur le relief (pour tracer les frontières). */
export function drapedRing(ring: Ring, lift: number, sea: boolean): [number, number, number][] {
  const r = densify(ring);
  const out = r.map(([x, y]) => [x, (sea ? SEA_H : terrainH(x, -y)) + lift, -y] as [number, number, number]);
  out.push(out[0]);
  return out;
}
