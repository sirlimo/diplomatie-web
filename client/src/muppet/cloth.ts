// Tissu simulé (Verlet + contraintes de distance, à la manière d'un « peignoir ») :
// chaque sommet du drap est une particule. Quelques rangées sont épinglées au squelette,
// les autres pendent sous la gravité, glissent sur un volume intérieur et forment des plis
// parce que les longueurs de repos sont plus longues que la peau (le tissu a du « mou »).

export type Collide = (pos: Float32Array, i: number) => void;

export class Cloth {
  pos: Float32Array; prev: Float32Array;
  pin: Float32Array;   // 1 = épinglé à sa cible, 0 = libre (sinon rappel léger vers la cible)
  private ca: number[] = []; private cb: number[] = []; private rest: number[] = []; private stiff: number[] = [];
  private started = false;
  constructor(public n: number) {
    this.pos = new Float32Array(n * 3); this.prev = new Float32Array(n * 3); this.pin = new Float32Array(n);
  }
  /** Oublie les contraintes et la vitesse (pour reconstruire le tissu). */
  reset() { this.ca = []; this.cb = []; this.rest = []; this.stiff = []; this.started = false; }
  link(a: number, b: number, rest: number, stiff = 1) { this.ca.push(a); this.cb.push(b); this.rest.push(rest); this.stiff.push(stiff); }
  dist(t: Float32Array, a: number, b: number) {
    const dx = t[a * 3] - t[b * 3], dy = t[a * 3 + 1] - t[b * 3 + 1], dz = t[a * 3 + 2] - t[b * 3 + 2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  /** Fait avancer la simulation ; `target` = position « peau » de chaque particule, donnée par le squelette. */
  step(dt: number, target: Float32Array, collide: Collide | null, iters = 7, substeps = 2, damp = 0.985) {
    const { pos, prev, pin, n } = this;
    if (!this.started || dt <= 0) {
      if (!this.started) { pos.set(target); prev.set(target); this.started = true; }
      if (dt <= 0) return;
    }
    const h = Math.min(dt, 1 / 30) / substeps;
    const g = -9.8 * h * h;
    for (let s = 0; s < substeps; s++) {
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        if (pin[i] >= 1) { prev[k] = pos[k] = target[k]; prev[k + 1] = pos[k + 1] = target[k + 1]; prev[k + 2] = pos[k + 2] = target[k + 2]; continue; }
        for (let c = 0; c < 3; c++) {
          const x = pos[k + c];
          pos[k + c] += (x - prev[k + c]) * damp + (c === 1 ? g : 0);
          prev[k + c] = x;
        }
      }
      for (let it = 0; it < iters; it++) {
        const ca = this.ca, cb = this.cb, rest = this.rest, st = this.stiff;
        for (let c = 0; c < ca.length; c++) {
          const a = ca[c], b = cb[c];
          const wa = pin[a] >= 1 ? 0 : 1, wb = pin[b] >= 1 ? 0 : 1;
          if (wa + wb === 0) continue;
          const ka = a * 3, kb = b * 3;
          const dx = pos[kb] - pos[ka], dy = pos[kb + 1] - pos[ka + 1], dz = pos[kb + 2] - pos[ka + 2];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const diff = ((d - rest[c]) / (d * (wa + wb))) * st[c];
          pos[ka] += dx * diff * wa; pos[ka + 1] += dy * diff * wa; pos[ka + 2] += dz * diff * wa;
          pos[kb] -= dx * diff * wb; pos[kb + 1] -= dy * diff * wb; pos[kb + 2] -= dz * diff * wb;
        }
        for (let i = 0; i < n; i++) {
          const w = pin[i];
          if (w >= 1) continue;
          const k = i * 3;
          if (w > 0) { pos[k] += (target[k] - pos[k]) * w; pos[k + 1] += (target[k + 1] - pos[k + 1]) * w; pos[k + 2] += (target[k + 2] - pos[k + 2]) * w; }
          collide?.(pos, i);
        }
      }
    }
  }
}

/** Repousse le point `i` hors d'une capsule [a,b] de rayon r. */
export function pushOutCapsule(pos: Float32Array, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) {
  const k = i * 3;
  const px = pos[k] - ax, py = pos[k + 1] - ay, pz = pos[k + 2] - az;
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const L = ux * ux + uy * uy + uz * uz || 1e-6;
  const t = Math.max(0, Math.min(1, (px * ux + py * uy + pz * uz) / L));
  const dx = px - ux * t, dy = py - uy * t, dz = pz - uz * t;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r || d2 < 1e-10) return;
  const d = Math.sqrt(d2), f = (r - d) / d;
  pos[k] += dx * f; pos[k + 1] += dy * f; pos[k + 2] += dz * f;
}
