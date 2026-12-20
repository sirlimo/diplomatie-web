// Marionnette « Muppet » procédurale : un squelette (colonne, tête à charnière, épaules,
// coudes, poignets, doigts) recouvert d'un « drap » de fourrure recalculé à chaque image.
// Le haut de la tête s'ouvre comme une vraie marionnette : charnière à l'arrière de la bouche.
import * as THREE from 'three';
import { furrify, makeFur, scaleUv, type FurKind } from './fur';
import { Cloth, pushOutCapsule } from './cloth';

export interface HandPose {
  pos: THREE.Vector3;   // cible de la main, repère de la poitrine (x vers sa gauche = écran droite, y haut, z vers la caméra)
  palm: THREE.Vector3;  // normale de la paume, même repère
  dir: THREE.Vector3;   // direction des doigts tendus
  curl: number;         // 0 main ouverte, 1 poing
  spread: number;       // écartement des doigts
}

export interface Pose {
  pitch: number; roll: number; yaw: number;   // courbure de la colonne (rad, pitch + = vers l'avant)
  headTilt: number; headTurn: number; headRoll: number;
  bob: number;                                  // petit saut vertical
  open: number;                                 // ouverture de la bouche 0..1
  smile: number;                                // -1 (moue) .. 1 (sourire)
  asym: number;                                 // bouche de travers
  lid: number; lidTilt: number; lidAsym: number;
  brow: number; browTilt: number; browAsym: number;
  lookX: number; lookY: number; pupil: number;
  hands: [HandPose, HandPose];                  // [0] main droite (écran gauche), [1] main gauche
}

export function makePose(): Pose {
  const hand = (s: number): HandPose => ({
    pos: new THREE.Vector3(s * 0.36, -0.52, 0.38), palm: new THREE.Vector3(0, -1, 0),
    dir: new THREE.Vector3(0, 0, 1), curl: 0.35, spread: 0.3,
  });
  return {
    pitch: 0, roll: 0, yaw: 0, headTilt: 0, headTurn: 0, headRoll: 0, bob: 0,
    open: 0, smile: 0.1, asym: 0, lid: 0, lidTilt: 0, lidAsym: 0, brow: 0, browTilt: 0, browAsym: 0,
    lookX: 0, lookY: 0, pupil: 1, hands: [hand(-1), hand(1)],
  };
}

/** Rapproche `cur` de `tgt` (lissage exponentiel), champ par champ. */
export function blendPose(cur: Pose, tgt: Pose, dt: number, speed = 9, mouthSpeed = 28) {
  const k = 1 - Math.exp(-speed * dt), km = 1 - Math.exp(-mouthSpeed * dt);
  for (const key of Object.keys(cur) as (keyof Pose)[]) {
    if (key === 'hands') continue;
    (cur[key] as number) += ((tgt[key] as number) - (cur[key] as number)) * (key === 'open' ? km : k);
  }
  const kh = 1 - Math.exp(-speed * 0.8 * dt);
  for (let i = 0; i < 2; i++) {
    const c = cur.hands[i], t = tgt.hands[i];
    c.pos.lerp(t.pos, kh); c.palm.lerp(t.palm, kh).normalize(); c.dir.lerp(t.dir, kh).normalize();
    c.curl += (t.curl - c.curl) * kh; c.spread += (t.spread - c.spread) * kh;
  }
}

// ---------- dimensions ----------
const LH = 0.98;         // hauteur du corps (taille → ligne de la bouche)
const UH = 0.42;          // hauteur du haut de la tête
const NV = 36, NU = 64, NH = 22;
const ROW_SHOULDER = Math.round(0.7 * NV);
const HEM = 1.0;                          // longueur du poncho, du col à l'ourlet
const L1 = 0.47, L2 = 0.44; // bras, avant-bras

function smooth(a: number, b: number, x: number) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function keys(v: number, k: [number, number][]) {
  if (v <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (v <= k[i][0]) {
    const t = smooth(k[i - 1][0], k[i][0], v); return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * t;
  }
  return k[k.length - 1][1];
}
const RX: [number, number][] = [[0, 0.36], [0.35, 0.43], [0.75, 0.44], [1, 0.42]];
const RZ: [number, number][] = [[0, 0.29], [0.35, 0.36], [0.7, 0.39], [1, 0.48]];
const RIM_X = keys(1, RX), RIM_Z = keys(1, RZ);

function gridIndex(rows: number, cols: number) {
  const idx: number[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  return idx;
}
function gridGeometry(rows: number, cols: number) {
  const g = new THREE.BufferGeometry();
  const n = (rows + 1) * (cols + 1);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.setIndex(gridIndex(rows, cols));
  return g;
}

/** Décalage vertical de la ligne de bouche (sourire / moue / bouche de travers). */
function mouthDy(theta: number, smile: number, asym: number) {
  const front = Math.max(0, Math.cos(theta));
  const x = Math.sin(theta);
  return front * front * (smile * 0.075 * (x * x * 2.2 - 0.55) + asym * 0.05 * x);
}

/** Tête « chaussette » : section en super-ellipse (dessus plat, flancs droits), bout avancé
 *  au-dessus de la bouche, dessus qui descend vers l'arrière. Repère : origine = centre de la bouche. */
function headBase(th: number, v: number, out: THREE.Vector3) {
  const phi = v * Math.PI / 2, p = 2.7;
  const y = UH * Math.pow(Math.sin(phi), 2 / p);
  const sc = Math.pow(Math.max(0, Math.cos(phi)), 2 / p);
  const front = Math.max(0, Math.cos(th));
  const toe = 0.12 * Math.sin(Math.PI * Math.min(1, v * 1.25)) * front * front;
  const z = RIM_Z * sc * Math.cos(th) + toe;
  return out.set(RIM_X * sc * Math.sin(th), y * (1 + 0.14 * (z / RIM_Z)), z);
}
/** Plis du tissu de la tête : rides sur les côtés, et à l'arrière qui se froissent quand la bouche s'ouvre. */
function headWrinkle(th: number, v: number, open: number) {
  const side = 1 - Math.max(0, Math.cos(th)) ** 2;
  const band = smooth(0.08, 0.45, v) * (1 - smooth(0.8, 1, v));
  const back = Math.max(0, -Math.cos(th));
  return 0.024 * side * band * Math.sin(th * 7 + 2.2 * Math.sin(v * 6 + th))
    + (0.012 + 0.03 * open) * back * (1 - smooth(0.2, 0.55, v)) * Math.sin(v * 34 + th * 2);
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

class Hand {
  group = new THREE.Group();
  fingers: { root: THREE.Group; mid: THREE.Group; tip: THREE.Group; thumb: boolean }[] = [];
  constructor(private side: number, fur: FurKind) {
    const palmG = scaleUv(new THREE.SphereGeometry(1, 20, 14), 0.45, 0.25);
    palmG.scale(0.07, 0.075, 0.036).translate(0, 0.055, 0);
    const palm = furrify(new THREE.Mesh(palmG), fur);
    palm.castShadow = true;
    this.group.add(palm);
    const seg = (len: number, r: number) => {
      const g = scaleUv(new THREE.CapsuleGeometry(r, len, 4, 10), 2 * Math.PI * r, len + 2 * r);
      g.translate(0, len / 2, 0);
      const m = furrify(new THREE.Mesh(g), fur); m.castShadow = true; return m;
    };
    const mk = (x: number, y: number, z: number, l1: number, l2: number, r: number, thumb: boolean) => {
      const root = new THREE.Group(); root.position.set(x, y, z);
      const mid = new THREE.Group(); root.add(mid);
      mid.add(seg(l1, r));
      const tip = new THREE.Group(); tip.position.y = l1 + r * 0.6; mid.add(tip);
      tip.add(seg(l2, r * 0.95));
      this.group.add(root);
      this.fingers.push({ root, mid, tip, thumb });
    };
    for (let i = 0; i < 3; i++) mk((i - 1) * 0.042, 0.115, 0, 0.045, 0.04, 0.021, false);
    mk(side * 0.06, 0.035, 0.012, 0.04, 0.035, 0.022, true);
  }
  pose(curl: number, spread: number, t: number) {
    this.fingers.forEach((f, i) => {
      if (f.thumb) {
        f.root.rotation.set(0.35 + curl * 0.9, 0, -this.side * (1.0 - curl * 0.5 + spread * 0.2), 'XZY');
        f.tip.rotation.x = curl * 0.9;
      } else {
        const wob = Math.sin(t * 2.3 + i * 1.7) * 0.05;
        f.root.rotation.set(curl * 1.25 + wob, 0, (i - 1) * -spread * 0.22);
        f.tip.rotation.x = curl * 1.35;
      }
    });
  }
}

class Arm {
  geo: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  hand: Hand;
  shoulder = new THREE.Vector3(); elbow = new THREE.Vector3(); wrist = new THREE.Vector3();
  private curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], false, 'centripetal');
  static SEG = 30; static RAD = 14;
  // manche en tissu : anneaux épinglés à l'épaule (dans le corps) et au poignet, lâche entre les deux
  cloth = new Cloth((Arm.SEG + 1) * Arm.RAD);
  private target = new Float32Array((Arm.SEG + 1) * Arm.RAD * 3);
  private linked = false;
  /** false : pas de manche propre, c'est le poncho du corps qui habille le bras. */
  sleeve = true;
  constructor(public side: number, fur: FurKind, handFur: FurKind) {
    this.geo = gridGeometry(Arm.SEG, Arm.RAD);
    for (let i = 0; i <= Arm.SEG; i++) for (let j = 0; j < Arm.RAD; j++) {
      const t = i / Arm.SEG;
      this.cloth.pin[i * Arm.RAD + j] = t < 0.2 ? 1 : i === Arm.SEG ? 1 : i === Arm.SEG - 1 ? 0.35 : t < 0.27 ? 0.25 : 0.012;
    }
    this.mesh = furrify(new THREE.Mesh(this.geo), fur);
    this.mesh.castShadow = true;
    this.hand = new Hand(side, handFur);
  }
  resetCloth() { this.cloth.reset(); this.linked = false; }
  update(S: THREE.Vector3, out: THREE.Vector3, target: THREE.Vector3, pole: THREE.Vector3, palm: THREE.Vector3, dir: THREE.Vector3, dt: number, slack: number) {
    // IK à deux os
    const d0 = v1.subVectors(target, S); let d = d0.length();
    d = Math.min(L1 + L2 - 0.005, Math.max(Math.abs(L1 - L2) + 0.02, d));
    const dir0 = d0.normalize();
    const a = (L1 * L1 + d * d - L2 * L2) / (2 * d);
    const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const perp = v2.copy(pole).addScaledVector(dir0, -pole.dot(dir0)).normalize();
    this.shoulder.copy(S);
    this.elbow.copy(S).addScaledVector(dir0, a).addScaledVector(perp, h);
    this.wrist.copy(S).addScaledVector(dir0, d);
    const pts = this.curve.points;
    pts[0].copy(S).addScaledVector(out, -0.1);
    pts[1].copy(S);
    pts[2].copy(this.elbow);
    pts[3].copy(this.wrist);
    if (this.sleeve) {
    // tube à transport parallèle
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const uv = this.geo.getAttribute('uv') as THREE.BufferAttribute;
    const tan = v3, nrm = v4.copy(out);
    let prev = this.curve.getPoint(0, new THREE.Vector3()), len = 0;
    for (let i = 0; i <= Arm.SEG; i++) {
      const t = i / Arm.SEG;
      const p = this.curve.getPoint(t, new THREE.Vector3());
      len += p.distanceTo(prev); prev = p;
      this.curve.getTangent(t, tan);
      nrm.addScaledVector(tan, -nrm.dot(tan)).normalize();
      const bin = new THREE.Vector3().crossVectors(tan, nrm);
      const r = (t < 0.25 ? 0.092 : t < 0.62 ? 0.092 - (t - 0.25) / 0.37 * 0.012 : 0.08 - (t - 0.62) / 0.38 * 0.026) * (t > 0.2 && t < 0.97 ? 1 + 0.12 * slack : 1);
      for (let j = 0; j < Arm.RAD; j++) {
        const ang = (j / Arm.RAD) * Math.PI * 2;
        const k = (i * Arm.RAD + j) * 3;
        this.target[k] = p.x + (nrm.x * Math.cos(ang) + bin.x * Math.sin(ang)) * r;
        this.target[k + 1] = p.y + (nrm.y * Math.cos(ang) + bin.y * Math.sin(ang)) * r;
        this.target[k + 2] = p.z + (nrm.z * Math.cos(ang) + bin.z * Math.sin(ang)) * r;
        if (!this.linked) { uv.setXY(i * (Arm.RAD + 1) + j, ang * r, len); if (j === 0) uv.setXY(i * (Arm.RAD + 1) + Arm.RAD, Math.PI * 2 * r, len); }
      }
    }
    const C = this.cloth, RAD = Arm.RAD;
    if (!this.linked) {
      // longueurs de repos plus longues que la peau : le tissu a du mou et fait des plis
      this.linked = true; uv.needsUpdate = true;
      const id = (i: number, j: number) => i * RAD + ((j + RAD) % RAD);
      for (let i = 0; i <= Arm.SEG; i++) for (let j = 0; j < RAD; j++) {
        const a = id(i, j);
        C.link(a, id(i, j + 1), C.dist(this.target, a, id(i, j + 1)));
        if (i < Arm.SEG) { const b = id(i + 1, j); C.link(a, b, C.dist(this.target, a, b) * (1 + 0.06 * slack)); C.link(a, id(i + 1, j + 1), C.dist(this.target, a, id(i + 1, j + 1)) * (1 + 0.05 * slack), 0.5); }
        if (i < Arm.SEG - 1) { const b = id(i + 2, j); C.link(a, b, C.dist(this.target, a, b) * (1 + 0.06 * slack), 0.45); }
        C.link(a, id(i, j + 2), C.dist(this.target, a, id(i, j + 2)), 0.3);
      }
    }
    const A = pts[0], E = this.elbow, W = this.wrist;
    C.step(dt, this.target, (P, i) => {
      pushOutCapsule(P, i, A.x, A.y, A.z, S.x, S.y, S.z, 0.075);
      pushOutCapsule(P, i, S.x, S.y, S.z, E.x, E.y, E.z, 0.062);
      pushOutCapsule(P, i, E.x, E.y, E.z, W.x, W.y, W.z, 0.052);
    });
    for (let i = 0; i <= Arm.SEG; i++) for (let j = 0; j <= RAD; j++) {
      const k = ((i * RAD) + (j % RAD)) * 3;
      pos.setXYZ(i * (RAD + 1) + j, C.pos[k], C.pos[k + 1], C.pos[k + 2]);
    }
    pos.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    }
    // main : doigts le long de `dir` mêlé à l'avant-bras, paume vers `palm`
    const fore = v1.subVectors(this.wrist, this.elbow).normalize();
    const y = v2.copy(fore).lerp(dir, 0.65).normalize();
    const z = v3.copy(palm).addScaledVector(y, -palm.dot(y));
    if (z.lengthSq() < 1e-4) z.set(0, 0, 1).addScaledVector(y, -y.z);
    z.normalize();
    const x = v4.crossVectors(y, z);
    this.hand.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    this.hand.group.position.copy(this.wrist).addScaledVector(y, -0.02);
  }
}

/** Googly eye : fond blanc plat, pupille noire libre qui roule sous une bulle transparente,
 *  paupière en feutre (segment de disque) et sourcil en fourrure. Repère : z = normale de la tête. */
class Eye {
  group = new THREE.Group();
  pupil: THREE.Mesh;
  lidPivot = new THREE.Group();
  lid: THREE.Mesh;
  brow = new THREE.Group();
  private lidGeo: THREE.BufferGeometry;
  off = new THREE.Vector2(); vel = new THREE.Vector2();
  private gq = new THREE.Quaternion();
  constructor(public side: number, public R: number, lidFur: FurKind, browFur: FurKind) {
    const back = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.02, 0.018, 48), new THREE.MeshStandardMaterial({ color: '#fbfbf6', roughness: 0.6 }));
    back.rotation.x = Math.PI / 2; back.position.z = 0.009; back.castShadow = true;
    this.group.add(back);
    const pr = R * 0.5;
    this.pupil = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 0.006, 40), new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.35 }));
    this.pupil.geometry.rotateX(Math.PI / 2);
    this.pupil.position.z = 0.022;
    this.group.add(this.pupil);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R * 1.01, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1, depthWrite: false }));
    dome.rotation.x = Math.PI / 2; dome.scale.set(1, 0.32, 1); dome.position.z = 0.018;
    this.group.add(dome);
    // paupière : segment de disque recalculé selon la fermeture
    this.lidGeo = new THREE.BufferGeometry();
    const N = 28;
    this.lidGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 2) * 3), 3));
    this.lidGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((N + 2) * 3).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
    this.lidGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((N + 2) * 2), 2));
    const idx: number[] = []; for (let j = 0; j < N; j++) idx.push(N + 1, j, j + 1);
    this.lidGeo.setIndex(idx);
    this.lid = furrify(new THREE.Mesh(this.lidGeo), lidFur);
    this.lid.position.z = R * 0.34;
    this.lidPivot.add(this.lid);
    this.group.add(this.lidPivot);
    // sourcil : simple trait noir légèrement arqué
    const arc = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-R * 0.85, -0.012, 0), new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(R * 0.85, -0.012, 0));
    const bm = new THREE.Mesh(new THREE.TubeGeometry(arc, 20, 0.017, 10), new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.6 }));
    bm.position.z = 0.02; void browFur;
    this.brow.add(bm);
    this.group.add(this.brow);
  }
  /** Physique googly : la pupille glisse sous la gravité et les secousses, un léger rappel vers le regard. */
  step(dt: number, look: THREE.Vector2, headAcc: THREE.Vector3) {
    this.group.getWorldQuaternion(this.gq).invert();
    const gl = new THREE.Vector3(0, -9.8, 0).applyQuaternion(this.gq);
    const al = headAcc.clone().applyQuaternion(this.gq);
    const lim = this.R * 0.5;
    const tx = look.x * lim * 1.6, ty = look.y * lim * 1.6;
    const ax = gl.x * 0.25 - al.x * 0.3 - 60 * (this.off.x - tx) - 4 * this.vel.x;
    const ay = gl.y * 0.25 - al.y * 0.3 - 60 * (this.off.y - ty) - 4 * this.vel.y;
    this.vel.x += ax * dt; this.vel.y += ay * dt;
    this.off.x += this.vel.x * dt; this.off.y += this.vel.y * dt;
    const m = this.off.length();
    if (m > lim) {
      this.off.multiplyScalar(lim / m);
      const nx = this.off.x / lim, ny = this.off.y / lim, vn = this.vel.x * nx + this.vel.y * ny;
      if (vn > 0) { this.vel.x -= 1.5 * vn * nx; this.vel.y -= 1.5 * vn * ny; }
    }
    this.pupil.position.x = this.off.x; this.pupil.position.y = this.off.y;
  }
  setLid(lid: number, tilt: number) {
    this.lidPivot.rotation.z = this.side * tilt * 0.5;
    const R = this.R * 1.04, yl = R - 2 * R * Math.min(1, Math.max(0, lid));
    const pos = this.lidGeo.getAttribute('position') as THREE.BufferAttribute;
    const uv = this.lidGeo.getAttribute('uv') as THREE.BufferAttribute;
    const N = pos.count - 2, a0 = Math.asin(Math.max(-1, Math.min(1, yl / R)));
    for (let j = 0; j <= N; j++) {
      const a = a0 + (Math.PI - 2 * a0) * (j / N);
      pos.setXYZ(j, R * Math.cos(a), Math.max(yl, R * Math.sin(a)), 0);
      uv.setXY(j, pos.getX(j) * 0.8, pos.getY(j) * 0.8);
    }
    pos.setXYZ(N + 1, 0, yl, 0); uv.setXY(N + 1, 0, yl * 0.8);
    pos.needsUpdate = true; uv.needsUpdate = true;
    this.lid.visible = lid > 0.02;
    this.lidGeo.computeBoundingSphere();
  }
}

/** Pan de tissu « poncho » entre le flanc du corps et le dessous de la manche :
 *  ses deux bords sont cousus aux particules du torse et de la manche, le milieu pend librement. */
class Web {
  static W = 10; static M = 18;
  cloth = new Cloth((Web.W + 1) * (Web.M + 1));
  target = new Float32Array((Web.W + 1) * (Web.M + 1) * 3);
  geo = gridGeometry(Web.M, Web.W);
  back: THREE.BufferGeometry;
  group = new THREE.Group();
  linked = false;
  constructor(public side: number, fur: FurKind) {
    for (let k = 0; k <= Web.M; k++) for (let j = 0; j <= Web.W; j++)
      this.cloth.pin[k * (Web.W + 1) + j] = j === 0 || j === Web.W ? 1 : 0.004;
    const uv = this.geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k <= Web.M; k++) for (let j = 0; j <= Web.W; j++) uv.setXY(k * (Web.W + 1) + j, j * 0.06, k * 0.05);
    // face arrière : mêmes sommets, normales opposées, triangles retournés (fourrure des deux côtés)
    this.back = new THREE.BufferGeometry();
    this.back.setAttribute('position', this.geo.getAttribute('position'));
    this.back.setAttribute('uv', uv);
    this.back.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((Web.W + 1) * (Web.M + 1) * 3), 3));
    const idx = Array.from(this.geo.getIndex()!.array);
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    this.back.setIndex(idx);
    const m1 = furrify(new THREE.Mesh(this.geo), fur), m2 = furrify(new THREE.Mesh(this.back), fur);
    m1.castShadow = true;
    this.group.add(m1, m2);
  }
  update(dt: number, torso: Float32Array, arm: Arm, slack: number, collide: (p: Float32Array, i: number) => void) {
    const { W, M } = Web, T = this.target, C = this.cloth;
    const jA = this.side < 0 ? NU / 4 : (3 * NU) / 4;
    for (let k = 0; k <= M; k++) {
      const iA = Math.round(0.16 * NV + (ROW_SHOULDER - 0.16 * NV) * (k / M));
      const iB = Math.round(Arm.SEG * (0.9 - 0.68 * (k / M)));
      const a = (iA * NU + jA) * 3, b = (iB * Arm.RAD + Arm.RAD / 2) * 3;
      for (let j = 0; j <= W; j++) {
        const t = j / W, o = (k * (W + 1) + j) * 3;
        for (let c = 0; c < 3; c++) T[o + c] = torso[a + c] + (arm.cloth.pos[b + c] - torso[a + c]) * t;
      }
    }
    if (!this.linked) {
      this.linked = true;
      const id = (k: number, j: number) => k * (W + 1) + j;
      for (let k = 0; k <= M; k++) {
        // largeur de repos : celle d'un poncho bras écartés (le tissu pend quand les bras sont baissés)
        const across = Math.max(C.dist(T, id(k, 0), id(k, W)) * 1.15, (0.25 + 0.6 * (1 - k / M)) * (0.8 + 0.2 * slack)) / W;
        for (let j = 0; j <= W; j++) {
          if (j < W) C.link(id(k, j), id(k, j + 1), across);
          if (j < W - 1) C.link(id(k, j), id(k, j + 2), across * 2, 0.4);
          if (k < M) {
            const along = Math.max(0.02, C.dist(T, id(k, j), id(k + 1, j)) * 1.04);
            C.link(id(k, j), id(k + 1, j), along);
            if (j < W) C.link(id(k, j), id(k + 1, j + 1), Math.hypot(along, across), 0.5);
          }
        }
      }
    }
    C.step(dt, T, collide, 6, 2);
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    (pos.array as Float32Array).set(C.pos);
    pos.needsUpdate = true;
    this.geo.computeVertexNormals();
    const n1 = this.geo.getAttribute('normal').array as Float32Array, n2 = this.back.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < n1.length; i++) (n2.array as Float32Array)[i] = -n1[i];
    n2.needsUpdate = true;
    this.geo.computeBoundingSphere(); this.back.boundingSphere = this.geo.boundingSphere;
  }
  reset() { this.cloth.reset(); this.linked = false; }
}

export class Muppet {
  root = new THREE.Group();
  fur: FurKind; shortFur: FurKind; browFur: FurKind;
  private bodyGeo = gridGeometry(NV, NU);
  private headGeo = gridGeometry(NH, NU);
  // poche de la bouche : le tissu rentre à l'intérieur (lèvre basse → mâchoire → gorge → palais → lèvre haute)
  static PS = 20;
  private pocketGeo = gridGeometry(Muppet.PS, NU);
  private neck = new THREE.Group();       // repère du haut du corps (ligne de bouche)
  private hinge = new THREE.Group();      // charnière à l'arrière de la bouche
  head = new THREE.Group();               // repère du haut de la tête (origine = centre de la bouche)
  arms: [Arm, Arm];
  eyes: [Eye, Eye];
  private frames: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  // torse en tissu : épinglé à la taille (caché par le pupitre) et au col (ligne de bouche, rigide)
  private torso = new Cloth((NV + 1) * NU);
  private torsoTarget = new Float32Array((NV + 1) * NU * 3);
  private torsoLinked = false;
  private rowInv: THREE.Matrix3[] = [];
  /** Ampleur du tissu : 0 = moulant, 1 = peignoir, 2 = très ample. */
  slack = 1;
  private bodyInside: THREE.BufferGeometry;
  webs: [Web, Web];
  private lastHead = new THREE.Vector3(); private lastHeadVel = new THREE.Vector3(); private headAcc = new THREE.Vector3();
  skeleton: THREE.LineSegments;
  joints: THREE.Points;
  flag: THREE.Mesh;
  headMesh: THREE.Mesh;

  constructor(color: string) {
    this.fur = makeFur({ shells: 34, length: 0.055, density: 210, color, curl: 0.9 });
    this.shortFur = makeFur({ shells: 14, length: 0.018, density: 420, color, curl: 0.5 });
    this.browFur = makeFur({ shells: 16, length: 0.025, density: 380, color: '#222', curl: 0.4 });
    for (let i = 0; i <= NV; i++) { this.frames.push({ p: new THREE.Vector3(), q: new THREE.Quaternion() }); this.rowInv.push(new THREE.Matrix3()); }
    // corps : accroché au col seulement, le reste pend librement jusqu'au pupitre
    for (let i = 0; i <= NV; i++) for (let j = 0; j < NU; j++)
      this.torso.pin[i * NU + j] = i === NV ? 1 : i === NV - 1 ? 0.5 : i === NV - 2 ? 0.15 : i === NV - 3 ? 0.04 : 0;

    const body = furrify(new THREE.Mesh(this.bodyGeo), this.fur); body.castShadow = true;
    this.root.add(body);
    // envers du poncho (visible par l'ourlet) : mêmes sommets, normales opposées
    this.bodyInside = new THREE.BufferGeometry();
    this.bodyInside.setAttribute('position', this.bodyGeo.getAttribute('position'));
    this.bodyInside.setAttribute('uv', this.bodyGeo.getAttribute('uv'));
    this.bodyInside.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((NV + 1) * (NU + 1) * 3), 3));
    const bidx = Array.from(this.bodyGeo.getIndex()!.array);
    for (let q = 0; q < bidx.length; q += 3) { const tq = bidx[q + 1]; bidx[q + 1] = bidx[q + 2]; bidx[q + 2] = tq; }
    this.bodyInside.setIndex(bidx);
    const inside = furrify(new THREE.Mesh(this.bodyInside), this.shortFur);
    this.root.add(inside);
    const pocket = furrify(new THREE.Mesh(this.pocketGeo), this.shortFur);
    const puv = this.pocketGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i <= Muppet.PS; i++) for (let j = 0; j <= NU; j++) puv.setXY(i * (NU + 1) + j, (j / NU) * 2.4, (i / Muppet.PS) * 0.7);
    this.root.add(pocket);

    this.root.add(this.neck);
    this.neck.add(this.hinge);
    this.hinge.position.z = -RIM_Z;
    this.hinge.add(this.head);
    this.head.position.z = RIM_Z;
    const headMesh = furrify(new THREE.Mesh(this.headGeo), this.fur); headMesh.castShadow = true;
    this.head.add(headMesh);
    this.headMesh = headMesh;

    // googly eyes collés sur le dessus de la tête, orientés selon la surface
    this.eyes = [new Eye(-1, 0.155, this.shortFur, this.browFur), new Eye(1, 0.155, this.shortFur, this.browFur)];
    for (const e of this.eyes) {
      // un peu décalés l'un de l'autre, collés à la surface (la fourrure est rasée dessous)
      const th = e.side < 0 ? -0.55 : 0.6, v = e.side < 0 ? 0.5 : 0.56;
      const p0 = headBase(th, v, new THREE.Vector3());
      const du = headBase(th + 0.02, v, new THREE.Vector3()).sub(headBase(th - 0.02, v, new THREE.Vector3()));
      const dv = headBase(th, v + 0.02, new THREE.Vector3()).sub(headBase(th, v - 0.02, new THREE.Vector3()));
      const n = new THREE.Vector3().crossVectors(du, dv).normalize().lerp(new THREE.Vector3(0, 0.1, 1).normalize(), 0.35).normalize();
      e.group.position.copy(p0).addScaledVector(n, 0.01);
      e.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      this.head.add(e.group);
    }

    // fourrure rasée sous et autour des yeux
    const cut = new Float32Array((NH + 1) * (NU + 1));
    const hb = new THREE.Vector3();
    for (let i = 0; i <= NH; i++) for (let j = 0; j <= NU; j++) {
      headBase(-Math.PI + (j / NU) * Math.PI * 2, i / NH, hb);
      let c = 0;
      for (const e of this.eyes) c = Math.max(c, 1 - smooth(e.R * 1.0, e.R * 1.55, hb.distanceTo(e.group.position)));
      cut[i * (NU + 1) + j] = c * 0.9;
    }
    this.headGeo.setAttribute('furCut', new THREE.BufferAttribute(cut, 1));
    this.arms = [new Arm(-1, this.fur, this.shortFur), new Arm(1, this.fur, this.shortFur)];
    for (const a of this.arms) { this.root.add(a.mesh); this.root.add(a.hand.group); }
    this.webs = [new Web(-1, this.fur), new Web(1, this.fur)];
    for (const w of this.webs) this.root.add(w.group);

    // écusson-drapeau en feutre cousu sur le torse
    const fg = new THREE.PlaneGeometry(0.22, 0.145, 12, 1);
    const fp = fg.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) fp.setZ(i, -(fp.getX(i) ** 2) / (2 * 0.46));
    fg.computeVertexNormals();
    this.flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ roughness: 0.9 }));
    this.flag.castShadow = true;
    this.root.add(this.flag);

    // superposition du squelette (bouton « Squelette »)
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
    this.skeleton = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: '#7CFFB2', depthTest: false, transparent: true }));
    this.skeleton.renderOrder = 999; this.skeleton.frustumCulled = false; this.skeleton.visible = false;
    this.joints = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 7, sizeAttenuation: false, depthTest: false, transparent: true }));
    this.joints.renderOrder = 1000; this.joints.frustumCulled = false; this.joints.visible = false;
    this.root.add(this.skeleton, this.joints);
  }

  setColors(fur: string, brow: string) {
    this.fur.setColor(fur);
    this.shortFur.setColor(fur);
    this.browFur.setColor(brow);
  }

  update(P: Pose, dt: number, t: number) {
    // ---- colonne : intégration d'une courbe à partir des angles ----
    const f = this.frames;
    f[0].p.set(0, P.bob, 0);
    f[0].q.setFromEuler(e1.set(0, P.yaw * 0.3, 0));
    const dl = LH / NV;
    for (let i = 1; i <= NV; i++) {
      const v = i / NV;
      const head = smooth(0.6, 1, v) * 2.5 / NV;
      q1.setFromEuler(e1.set((P.pitch / NV) + P.headTilt * head, (P.yaw * 0.7 / NV) + P.headTurn * head, (P.roll / NV) + P.headRoll * head, 'YXZ'));
      f[i].q.copy(f[i - 1].q).multiply(q1);
      f[i].p.copy(f[i - 1].p).add(v1.copy(UP).applyQuaternion(f[i - 1].q).multiplyScalar(dl));
    }
    for (let i = 0; i <= NV; i++) this.rowInv[i].setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(f[i].q)).transpose();

    // ---- bras (squelette caché) ----
    const sf = f[ROW_SHOULDER];
    const rxS = keys(ROW_SHOULDER / NV, RX);
    for (let i = 0; i < 2; i++) {
      const a = this.arms[i], hpz = P.hands[i], s = a.side;
      const S = v1.set(s * (rxS - 0.05), 0.05, -0.03).applyQuaternion(sf.q).add(sf.p).clone();
      const out = new THREE.Vector3(s, 0, 0).applyQuaternion(sf.q);
      const Tg = hpz.pos.clone().applyQuaternion(sf.q).add(sf.p);
      const pole = new THREE.Vector3(s * 0.9, -0.55, -0.6).applyQuaternion(sf.q);
      a.update(S, out, Tg, pole, hpz.palm.clone().applyQuaternion(sf.q), hpz.dir.clone().applyQuaternion(sf.q), dt, this.slack);
      a.hand.pose(hpz.curl, hpz.spread, t);
    }

    // ---- poncho : un seul tissu ----
    const pos = this.bodyGeo.getAttribute('position') as THREE.BufferAttribute;
    const uv = this.bodyGeo.getAttribute('uv') as THREE.BufferAttribute;
    const T = this.torsoTarget, C = this.torso, top = f[NV];
    const dh = HEM / NV;
    for (let i = 0; i <= NV; i++) {
      const v = i / NV, flare = 1 + 0.18 * (1 - v) + 0.1 * Math.sin(Math.PI * v);
      for (let j = 0; j < NU; j++) {
        const th = -Math.PI + (j / NU) * Math.PI * 2;
        if (i === NV) {
          // col = bord de la bouche (bombé devant)
          const front = Math.max(0, Math.cos(th));
          const lip = 1 + 0.08 * front * front;
          v2.set(RIM_X * lip * Math.sin(th), mouthDy(th, P.smile, P.asym), RIM_Z * lip * Math.cos(th)).applyQuaternion(top.q).add(top.p);
        } else {
          // forme de repos : cloche qui pend sous le col (sert de repère, ces points sont libres)
          v2.set(RIM_X * flare * Math.sin(th), 0, RIM_Z * flare * Math.cos(th)).applyQuaternion(top.q).add(top.p);
          v2.y -= (NV - i) * dh;
        }
        const k = (i * NU + j) * 3;
        T[k] = v2.x; T[k + 1] = v2.y; T[k + 2] = v2.z;
        if (!this.torsoLinked) uv.setXY(i * (NU + 1) + j, (j / NU) * 3.2, v * HEM);
      }
      if (!this.torsoLinked) uv.setXY(i * (NU + 1) + NU, 3.2, v * HEM);
    }
    if (!this.torsoLinked) {
      // longueurs de repos prises sur la cloche : un tissu ample, qui n'épouse pas le corps
      this.torsoLinked = true; uv.needsUpdate = true;
      const sl = 1 + 0.08 * this.slack, id = (i: number, j: number) => i * NU + ((j + NU) % NU);
      for (let i = 0; i <= NV; i++) for (let j = 0; j < NU; j++) {
        const a = id(i, j);
        C.link(a, id(i, j + 1), C.dist(T, a, id(i, j + 1)) * sl);
        C.link(a, id(i, j + 2), C.dist(T, a, id(i, j + 2)) * sl, 0.3);
        if (i < NV) {
          C.link(a, id(i + 1, j), C.dist(T, a, id(i + 1, j)));
          C.link(a, id(i + 1, j + 1), C.dist(T, a, id(i + 1, j + 1)) * sl, 0.4);
          C.link(a, id(i + 1, j - 1), C.dist(T, a, id(i + 1, j - 1)) * sl, 0.4);
        }
        if (i < NV - 1) C.link(a, id(i + 2, j), C.dist(T, a, id(i + 2, j)), 0.5);
      }
    }
    // volumes cachés : haut du dos et épaules, bras du marionnettiste qui tient la tête, bras, pupitre
    const spineTop = f[Math.round(0.62 * NV)].p;
    C.step(dt, T, (Pp, idx) => {
      const k = idx * 3;
      const ri = Math.max(0, Math.min(NV, Math.round((Pp[k + 1] - f[0].p.y) / (LH / NV))));
      if (ri > 0.66 * NV) {
        const fr = f[ri];
        v2.set(Pp[k] - fr.p.x, Pp[k + 1] - fr.p.y, Pp[k + 2] - fr.p.z).applyMatrix3(this.rowInv[ri]);
        const vv = ri / NV, rx = keys(vv, RX) * 0.92, rz = keys(vv, RZ) * 0.92;
        const e = (v2.x / rx) ** 2 + (v2.z / rz) ** 2;
        if (e < 1 && e > 1e-6) {
          v2.x /= Math.sqrt(e); v2.z /= Math.sqrt(e);
          v2.applyQuaternion(fr.q).add(fr.p);
          Pp[k] = v2.x; Pp[k + 1] = v2.y; Pp[k + 2] = v2.z;
        }
      }
      pushOutCapsule(Pp, idx, f[0].p.x, f[0].p.y - 0.3, f[0].p.z, spineTop.x, spineTop.y, spineTop.z, 0.13);
      if (Pp[k + 1] < 0.062 && Math.abs(Pp[k]) < 1.3 && Pp[k + 2] > -0.55 && Pp[k + 2] < 0.9) Pp[k + 1] = 0.062;
    }, 7, 2);
    for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) {
      const k = (i * NU + (j % NU)) * 3;
      pos.setXYZ(i * (NU + 1) + j, C.pos[k], C.pos[k + 1], C.pos[k + 2]);
    }
    pos.needsUpdate = true; uv.needsUpdate = true;
    this.bodyGeo.computeVertexNormals();
    const bn = this.bodyGeo.getAttribute('normal').array as Float32Array, ibn = this.bodyInside.getAttribute('normal') as THREE.BufferAttribute;
    for (let q = 0; q < bn.length; q++) (ibn.array as Float32Array)[q] = -bn[q];
    ibn.needsUpdate = true;
    // pans lâches entre le dessous des manches et les flancs
    const webCollide = (Pp: Float32Array, idx: number) => {
      const k = idx * 3;
      pushOutCapsule(Pp, idx, f[0].p.x, f[0].p.y - 0.3, f[0].p.z, spineTop.x, spineTop.y, spineTop.z, 0.2);
      if (Pp[k + 1] < 0.062 && Math.abs(Pp[k]) < 1.3 && Pp[k + 2] > -0.55 && Pp[k + 2] < 0.9) Pp[k + 1] = 0.062;
    };
    this.webs.forEach((w, i) => w.update(dt, this.torso.pos, this.arms[i], this.slack, webCollide));

    this.neck.position.copy(top.p);
    this.neck.quaternion.copy(top.q);
    this.hinge.rotation.x = -P.open * 0.52;

    // ---- haut de la tête (repère local de la bouche) ----
    const hp = this.headGeo.getAttribute('position') as THREE.BufferAttribute;
    const hu = this.headGeo.getAttribute('uv') as THREE.BufferAttribute;
    const A = P.open * 0.52;
    for (let i = 0; i <= NH; i++) {
      const v = i / NH;
      for (let j = 0; j <= NU; j++) {
        const th = -Math.PI + (j / NU) * Math.PI * 2;
        headBase(th, v, v2);
        const r = Math.hypot(v2.x, v2.z) || 1;
        const fr = Math.max(0, Math.cos(th));
        const wr = 1 + headWrinkle(th, v, P.open) / r + 0.08 * fr * fr * Math.exp(-(((v - 0.05) / 0.07) ** 2));
        v2.x *= wr; v2.z *= wr;
        v2.y += (1 - v) * (1 - v) * mouthDy(th, P.smile, P.asym);
        // commissures : seul l'avant s'ouvre ; sur les côtés et à l'arrière le tissu reste fermé
        const b = A * smooth(0.38 * Math.PI, 0.62 * Math.PI, Math.abs(th)) * (1 - smooth(0, 0.55, v));
        if (b > 1e-4) {
          const zz = v2.z + RIM_Z, cb = Math.cos(b), sb = Math.sin(b);
          const ny = v2.y * cb - zz * sb, nz = v2.y * sb + zz * cb;
          v2.y = ny; v2.z = nz - RIM_Z;
        }
        const k = i * (NU + 1) + j;
        hp.setXYZ(k, v2.x, v2.y, v2.z);
        hu.setXY(k, (j / NU) * 2.6 * Math.max(r / RIM_X, 0.3), v * 0.8);
      }
    }
    hp.needsUpdate = true; hu.needsUpdate = true;
    this.headGeo.computeVertexNormals();
    this.updatePocket(pos, hp);

    // ---- visage ----
    this.head.updateWorldMatrix(true, false);
    const hw = v3.setFromMatrixPosition(this.head.matrixWorld);
    if (dt > 0) {
      const vel = v4.subVectors(hw, this.lastHead).divideScalar(dt);
      this.headAcc.subVectors(vel, this.lastHeadVel).divideScalar(dt).clampLength(0, 40);
      this.lastHeadVel.copy(vel);
    }
    this.lastHead.copy(hw);
    const look = new THREE.Vector2(P.lookX * 0.5, P.lookY * 0.5 + 0.08);
    const acc = this.headAcc.clone().applyQuaternion(q1.copy(this.neck.quaternion).invert());
    this.eyes.forEach((e, i) => {
      e.step(Math.min(dt, 0.05), look, acc);
      e.pupil.scale.set(P.pupil, P.pupil, 1);
      e.setLid(P.lid + (i === 1 ? P.lidAsym : -P.lidAsym * 0.3), P.lidTilt);
      e.brow.position.y = e.R + 0.055 + P.brow * 0.04 + (i === 1 ? P.browAsym * 0.035 : 0);
      e.brow.rotation.z = e.side * P.browTilt * 0.45;
    });


    // l'écusson suit le tissu (particule de devant, à mi-hauteur)
    const C2 = this.torso.pos, iF = Math.round(0.5 * NV), jF = NU / 2;
    const at = (i: number, j: number, o: THREE.Vector3) => o.set(C2[(i * NU + j) * 3], C2[(i * NU + j) * 3 + 1], C2[(i * NU + j) * 3 + 2]);
    const ctr = at(iF, jF, new THREE.Vector3());
    const right = at(iF, jF + 2, new THREE.Vector3()).sub(at(iF, jF - 2, v3)).normalize();
    const upv = at(iF + 2, jF, new THREE.Vector3()).sub(at(iF - 2, jF, v3));
    const nz = new THREE.Vector3().crossVectors(right, upv).normalize();
    const ny = new THREE.Vector3().crossVectors(nz, right);
    this.flag.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, ny, nz));
    this.flag.position.copy(ctr).addScaledVector(nz, 0.062);

    if (this.skeleton.visible) this.drawSkeleton();
  }

  /** Change l'ampleur du tissu : le drap est reconstruit à la prochaine image. */
  setSlack(v: number) {
    this.slack = v;
    this.torso.reset(); this.torsoLinked = false;
    for (const a of this.arms) a.resetCloth();
    for (const w of this.webs) w.reset();

  }
  /** Poche de la bouche, recalculée à partir des deux bords (lèvre du corps, lèvre de la tête). */
  private updatePocket(body: THREE.BufferAttribute, head: THREE.BufferAttribute) {
    this.head.updateWorldMatrix(true, false);
    const top = this.frames[NV];
    const upL = new THREE.Vector3(0, 1, 0).applyQuaternion(top.q);
    const backL = new THREE.Vector3(0, 0, -1).applyQuaternion(top.q);
    const hq = new THREE.Quaternion().setFromRotationMatrix(this.head.matrixWorld);
    const upU = new THREE.Vector3(0, 1, 0).applyQuaternion(hq);
    const Lc = top.p, Uc = new THREE.Vector3().setFromMatrixPosition(this.head.matrixWorld);
    const mid = Lc.clone().add(Uc).multiplyScalar(0.5).addScaledVector(backL, 0.1);
    const L = new THREE.Vector3(), U = new THREE.Vector3();
    const ctrl = [0, 1, 2, 3, 4, 5, 6].map(() => new THREE.Vector3());
    const pp = this.pocketGeo.getAttribute('position') as THREE.BufferAttribute;
    const PS = Muppet.PS, o = new THREE.Vector3();
    for (let j = 0; j <= NU; j++) {
      const kb = NV * (NU + 1) + j;
      L.set(body.getX(kb), body.getY(kb), body.getZ(kb));
      U.set(head.getX(j), head.getY(j), head.getZ(j)).applyMatrix4(this.head.matrixWorld);
      const gap = L.distanceTo(U);
      ctrl[0].copy(L);
      ctrl[1].copy(L).addScaledVector(upL, 0.035).lerp(Lc, 0.12);                         // bord arrondi
      ctrl[2].copy(Lc).addScaledVector(o.subVectors(L, Lc), 0.72).addScaledVector(upL, -0.07 - gap * 0.15);  // plancher
      ctrl[3].copy(mid).addScaledVector(o.subVectors(L, Lc).add(U).sub(Uc), 0.42);          // gorge
      ctrl[4].copy(Uc).addScaledVector(o.subVectors(U, Uc), 0.72).addScaledVector(upU, 0.06 + gap * 0.1);    // palais
      ctrl[5].copy(U).addScaledVector(upU, -0.035).lerp(Uc, 0.12);
      ctrl[6].copy(U);
      for (let i = 0; i <= PS; i++) {
        // Catmull-Rom uniforme à travers les 7 points de contrôle
        const x = (i / PS) * 6, seg = Math.min(5, Math.floor(x)), t = x - seg;
        const p0 = ctrl[Math.max(0, seg - 1)], p1 = ctrl[seg], p2 = ctrl[seg + 1], p3 = ctrl[Math.min(6, seg + 2)];
        const t2 = t * t, t3 = t2 * t;
        const f0 = -0.5 * t3 + t2 - 0.5 * t, f1 = 1.5 * t3 - 2.5 * t2 + 1, f2 = -1.5 * t3 + 2 * t2 + 0.5 * t, f3 = 0.5 * t3 - 0.5 * t2;
        pp.setXYZ(i * (NU + 1) + j,
          p0.x * f0 + p1.x * f1 + p2.x * f2 + p3.x * f3,
          p0.y * f0 + p1.y * f1 + p2.y * f2 + p3.y * f3,
          p0.z * f0 + p1.z * f1 + p2.z * f2 + p3.z * f3);
      }
    }
    pp.needsUpdate = true;
    this.pocketGeo.computeVertexNormals();
    // les poils doivent pousser vers l'intérieur de la bouche : on retourne les normales si besoin
    const nn = this.pocketGeo.getAttribute('normal') as THREE.BufferAttribute;
    const kf = Math.round(PS * 0.3) * (NU + 1) + NU / 2;
    if (nn.getX(kf) * upL.x + nn.getY(kf) * upL.y + nn.getZ(kf) * upL.z < 0) {
      for (let i = 0; i < nn.array.length; i++) (nn.array as Float32Array)[i] *= -1;
      nn.needsUpdate = true;
    }
  }
  setFlag(tex: THREE.Texture) {
    const m = this.flag.material as THREE.MeshStandardMaterial;
    m.map?.dispose(); m.map = tex; m.needsUpdate = true;
  }
  /** Repère de la poitrine (où sont exprimées les cibles des mains). */
  chestFrame() { return this.frames[ROW_SHOULDER]; }
  worldToChest(w: THREE.Vector3) {
    const f = this.chestFrame();
    return w.clone().sub(f.p).applyQuaternion(f.q.clone().invert());
  }

  private drawSkeleton() {
    const pts: THREE.Vector3[] = [];
    const seg = (a: THREE.Vector3, b: THREE.Vector3) => pts.push(a.clone(), b.clone());
    for (let i = 0; i < NV; i += 6) seg(this.frames[i].p, this.frames[Math.min(NV, i + 6)].p);
    const top = this.frames[NV].p;
    const hingeW = new THREE.Vector3().setFromMatrixPosition(this.hinge.matrixWorld);
    const headTop = new THREE.Vector3(0, UH, 0).applyMatrix4(this.head.matrixWorld);
    seg(top, hingeW); seg(hingeW, headTop);
    const sf = this.frames[ROW_SHOULDER].p;
    for (const a of this.arms) {
      seg(sf, a.shoulder); seg(a.shoulder, a.elbow); seg(a.elbow, a.wrist);
      for (const fg of a.hand.fingers) {
        const r = new THREE.Vector3().setFromMatrixPosition(fg.root.matrixWorld);
        const m = new THREE.Vector3().setFromMatrixPosition(fg.tip.matrixWorld);
        seg(a.wrist, r); seg(r, m);
      }
    }
    const attr = this.skeleton.geometry.getAttribute('position') as THREE.BufferAttribute;
    pts.slice(0, 64).forEach((p, i) => attr.setXYZ(i, p.x, p.y, p.z));
    this.skeleton.geometry.setDrawRange(0, Math.min(64, pts.length));
    attr.needsUpdate = true;
  }
}
