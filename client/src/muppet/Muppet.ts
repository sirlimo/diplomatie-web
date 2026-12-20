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
const LH = 0.8;          // hauteur du corps (taille → ligne de la bouche)
const UH = 0.56;          // hauteur du haut de la tête
const NV = 36, NU = 64, NH = 22;
const ROW_SHOULDER = Math.round(0.7 * NV);
const L1 = 0.36, L2 = 0.34; // bras, avant-bras

function smooth(a: number, b: number, x: number) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function keys(v: number, k: [number, number][]) {
  if (v <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (v <= k[i][0]) {
    const t = smooth(k[i - 1][0], k[i][0], v); return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * t;
  }
  return k[k.length - 1][1];
}
const RX: [number, number][] = [[0, 0.36], [0.35, 0.43], [0.75, 0.45], [1, 0.47]];
const RZ: [number, number][] = [[0, 0.29], [0.35, 0.36], [0.75, 0.37], [1, 0.38]];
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
function fanGeometry(n: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 2) * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const idx: number[] = [];
  for (let j = 0; j < n; j++) idx.push(n + 1, j, j + 1);
  g.setIndex(idx);
  return g;
}

/** Décalage vertical de la ligne de bouche (sourire / moue / bouche de travers). */
function mouthDy(theta: number, smile: number, asym: number) {
  const front = Math.max(0, Math.cos(theta));
  const x = Math.sin(theta);
  return front * front * (smile * 0.075 * (x * x * 2.2 - 0.55) + asym * 0.05 * x);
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
  constructor(public side: number, fur: FurKind, handFur: FurKind) {
    this.geo = gridGeometry(Arm.SEG, Arm.RAD);
    for (let i = 0; i <= Arm.SEG; i++) for (let j = 0; j < Arm.RAD; j++) {
      const t = i / Arm.SEG;
      this.cloth.pin[i * Arm.RAD + j] = t < 0.2 ? 1 : i === Arm.SEG ? 1 : i === Arm.SEG - 1 ? 0.35 : t < 0.27 ? 0.25 : 0.004;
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
      const r = (t < 0.25 ? 0.092 : t < 0.62 ? 0.092 - (t - 0.25) / 0.37 * 0.012 : 0.08 - (t - 0.62) / 0.38 * 0.026) * (t > 0.2 && t < 0.97 ? 1 + 0.25 * slack : 1);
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
        if (i < Arm.SEG) { const b = id(i + 1, j); C.link(a, b, C.dist(this.target, a, b) * (1 + 0.12 * slack)); C.link(a, id(i + 1, j + 1), C.dist(this.target, a, id(i + 1, j + 1)) * (1 + 0.1 * slack), 0.5); }
        if (i < Arm.SEG - 1) { const b = id(i + 2, j); C.link(a, b, C.dist(this.target, a, b) * (1 + 0.12 * slack), 0.2); }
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

class Eye {
  group = new THREE.Group();
  pupilPivot = new THREE.Group();
  pupil: THREE.Mesh;
  lidPivot = new THREE.Group();
  lid: THREE.Mesh;
  off = new THREE.Vector2(); vel = new THREE.Vector2();
  constructor(public side: number, public R: number, lidFur: FurKind, private k: number) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), new THREE.MeshStandardMaterial({ color: '#fbfbf6', roughness: 0.35 }));
    white.castShadow = true;
    this.group.add(white);
    this.pupil = new THREE.Mesh(new THREE.SphereGeometry(R * 0.42, 24, 16), new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.2 }));
    this.pupil.scale.set(1, 1, 0.3);
    this.pupil.position.z = R * 0.93;
    this.pupilPivot.add(this.pupil);
    this.group.add(this.pupilPivot);
    const lidG = scaleUv(new THREE.SphereGeometry(R * 1.06, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), 2 * Math.PI * R, R * 1.6);
    this.lid = furrify(new THREE.Mesh(lidG), lidFur);
    this.lidPivot.add(this.lid);
    this.group.add(this.lidPivot);
  }
  /** Physique « œil qui roule » : la pupille est un poids libre rappelé vers le regard. */
  step(dt: number, look: THREE.Vector2, headAcc: THREE.Vector3) {
    const kk = this.k, c = 5.5;
    const ax = -kk * (this.off.x - look.x) - c * this.vel.x - headAcc.x * 1.4;
    const ay = -kk * (this.off.y - look.y) - c * this.vel.y - headAcc.y * 1.4 - 1.2;
    this.vel.x += ax * dt; this.vel.y += ay * dt;
    this.off.x += this.vel.x * dt; this.off.y += this.vel.y * dt;
    const m = this.off.length();
    if (m > 0.62) { this.off.multiplyScalar(0.62 / m); this.vel.multiplyScalar(-0.35); }
    this.pupilPivot.rotation.set(-this.off.y, this.off.x, 0);
  }
  setLid(lid: number, tilt: number) {
    this.lidPivot.rotation.z = this.side * tilt * 0.55;
    this.lid.rotation.x = THREE.MathUtils.lerp(-0.75, Math.PI / 2 + 0.05, Math.min(1, Math.max(0, lid)));
  }
}

export class Muppet {
  root = new THREE.Group();
  fur: FurKind; shortFur: FurKind; browFur: FurKind;
  private bodyGeo = gridGeometry(NV, NU);
  private headGeo = gridGeometry(NH, NU);
  private lowCap = fanGeometry(NU);
  private upCap = fanGeometry(NU);
  private neck = new THREE.Group();       // repère du haut du corps (ligne de bouche)
  private hinge = new THREE.Group();      // charnière à l'arrière de la bouche
  head = new THREE.Group();               // repère du haut de la tête (origine = centre de la bouche)
  private tongue: THREE.Mesh;
  arms: [Arm, Arm];
  eyes: [Eye, Eye];
  brows: THREE.Group[] = [];
  nose: THREE.Mesh;
  private frames: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  // torse en tissu : épinglé à la taille (caché par le pupitre) et au col (ligne de bouche, rigide)
  private torso = new Cloth((NV + 1) * NU);
  private torsoTarget = new Float32Array((NV + 1) * NU * 3);
  private torsoLinked = false;
  private rowInv: THREE.Matrix3[] = [];
  /** Ampleur du tissu : 0 = moulant, 1 = peignoir, 2 = très ample. */
  slack = 1;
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
    for (let i = 0; i <= NV; i++) for (let j = 0; j < NU; j++)
      this.torso.pin[i * NU + j] = i <= 1 || i === NV ? 1 : i === 2 ? 0.3 : i === NV - 1 ? 0.4 : i === NV - 2 ? 0.12 : 0.008;

    const body = furrify(new THREE.Mesh(this.bodyGeo), this.fur); body.castShadow = true;
    this.root.add(body);
    const inside = new THREE.MeshStandardMaterial({ color: '#7a1424', roughness: 0.7, side: THREE.DoubleSide });
    const lc = new THREE.Mesh(this.lowCap, inside); lc.frustumCulled = false; this.root.add(lc);

    this.root.add(this.neck);
    this.neck.add(this.hinge);
    this.hinge.position.z = -RIM_Z;
    this.hinge.add(this.head);
    this.head.position.z = RIM_Z;
    const headMesh = furrify(new THREE.Mesh(this.headGeo), this.fur); headMesh.castShadow = true;
    this.head.add(headMesh);
    this.headMesh = headMesh;
    const uc = new THREE.Mesh(this.upCap, new THREE.MeshStandardMaterial({ color: '#120204', roughness: 0.9, side: THREE.DoubleSide }));
    uc.frustumCulled = false; this.head.add(uc);
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: '#c8475d', roughness: 0.6 }));
    this.tongue.scale.set(0.15, 0.045, 0.13);
    this.tongue.position.set(0, -0.05, 0.0);
    this.neck.add(this.tongue);

    // yeux posés sur le dessus de la tête
    this.eyes = [new Eye(-1, 0.115, this.shortFur, 46), new Eye(1, 0.115, this.shortFur, 38)];
    for (const e of this.eyes) {
      e.group.position.set(e.side * 0.13, 0.47, 0.245);
      e.group.rotation.set(-0.12, e.side * 0.22, 0);
      this.head.add(e.group);
      const brow = new THREE.Group();
      const bm = furrify(new THREE.Mesh(scaleUv(new THREE.CapsuleGeometry(0.024, 0.11, 4, 10), 0.15, 0.16)), this.browFur);
      bm.rotation.z = Math.PI / 2;
      brow.add(bm);
      brow.position.set(e.side * 0.135, 0.62, 0.22);
      brow.rotation.y = e.side * 0.3;
      this.head.add(brow);
      this.brows.push(brow);
    }
    this.nose = new THREE.Mesh(scaleUv(new THREE.SphereGeometry(0.06, 24, 16), 0.38, 0.19));
    furrify(this.nose, this.shortFur);
    this.nose.position.set(0, 0.15, 0.41);
    this.nose.scale.set(1.15, 0.9, 1);
    this.head.add(this.nose);

    this.arms = [new Arm(-1, this.fur, this.shortFur), new Arm(1, this.fur, this.shortFur)];
    for (const a of this.arms) { this.root.add(a.mesh); this.root.add(a.hand.group); }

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

  setColors(fur: string, nose: string, brow: string) {
    this.fur.setColor(fur);
    this.shortFur.setColor(fur);
    this.browFur.setColor(brow);
    const nm = new THREE.MeshStandardMaterial({ color: nose, roughness: 0.7 });
    (this.nose.material as THREE.Material).dispose?.();
    this.nose.material = nm;
    this.nose.children.forEach((c) => ((c as THREE.Mesh).visible = false));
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
    const breath = 1 + 0.012 * Math.sin(t * 1.9);
    const pos = this.bodyGeo.getAttribute('position') as THREE.BufferAttribute;
    const uv = this.bodyGeo.getAttribute('uv') as THREE.BufferAttribute;
    const T = this.torsoTarget, C = this.torso;
    for (let i = 0; i <= NV; i++) {
      const v = i / NV;
      const rx = keys(v, RX) * (v < 0.8 ? breath : 1), rz0 = keys(v, RZ) * (v < 0.8 ? breath : 1);
      const w = smooth(0.82, 1, v);
      for (let j = 0; j < NU; j++) {
        const th = -Math.PI + (j / NU) * Math.PI * 2;
        const front = Math.max(0, Math.cos(th));
        const rz = rz0 + front * 0.035 * Math.sin(Math.PI * v);
        v2.set(rx * Math.sin(th), w * w * mouthDy(th, P.smile, P.asym), rz * Math.cos(th)).applyQuaternion(f[i].q).add(f[i].p);
        const k = (i * NU + j) * 3;
        T[k] = v2.x; T[k + 1] = v2.y; T[k + 2] = v2.z;
        if (!this.torsoLinked) uv.setXY(i * (NU + 1) + j, (j / NU) * 2.7, v * LH);
      }
      if (!this.torsoLinked) uv.setXY(i * (NU + 1) + NU, 2.7, v * LH);
      this.rowInv[i].setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(f[i].q)).transpose();
    }
    if (!this.torsoLinked) {
      // le tissu est plus large que la peau (mou en tour de taille), un peu plus long aussi
      this.torsoLinked = true; uv.needsUpdate = true;
      const sl = this.slack, id = (i: number, j: number) => i * NU + ((j + NU) % NU);
      for (let i = 0; i <= NV; i++) for (let j = 0; j < NU; j++) {
        const a = id(i, j);
        C.link(a, id(i, j + 1), C.dist(T, a, id(i, j + 1)) * (1 + 0.16 * sl));
        C.link(a, id(i, j + 2), C.dist(T, a, id(i, j + 2)) * (1 + 0.16 * sl), 0.15);
        if (i < NV) {
          C.link(a, id(i + 1, j), C.dist(T, a, id(i + 1, j)) * (1 + 0.05 * sl));
          C.link(a, id(i + 1, j + 1), C.dist(T, a, id(i + 1, j + 1)) * (1 + 0.1 * sl), 0.4);
          C.link(a, id(i + 1, j - 1), C.dist(T, a, id(i + 1, j - 1)) * (1 + 0.1 * sl), 0.4);
        }
        if (i < NV - 1) C.link(a, id(i + 2, j), C.dist(T, a, id(i + 2, j)) * (1 + 0.05 * sl), 0.25);
      }
    }
    // volume intérieur : le tissu glisse sur un corps un peu plus mince que la peau, et sur les bras
    const arms = this.arms;
    C.step(dt, T, (Pp, idx) => {
      const i = Math.floor(idx / NU), k = idx * 3, fr = f[i];
      v2.set(Pp[k] - fr.p.x, Pp[k + 1] - fr.p.y, Pp[k + 2] - fr.p.z).applyMatrix3(this.rowInv[i]);
      const v = i / NV, rx = keys(v, RX) * 0.9, rz = keys(v, RZ) * 0.9;
      const e = (v2.x / rx) ** 2 + (v2.z / rz) ** 2;
      if (e < 1 && e > 1e-6) {
        v2.x /= Math.sqrt(e); v2.z /= Math.sqrt(e);
        v2.applyQuaternion(fr.q).add(fr.p);
        Pp[k] = v2.x; Pp[k + 1] = v2.y; Pp[k + 2] = v2.z;
      }
      for (const a of arms) {
        pushOutCapsule(Pp, idx, a.shoulder.x, a.shoulder.y, a.shoulder.z, a.elbow.x, a.elbow.y, a.elbow.z, 0.085);
      }
    });
    for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) {
      const k = (i * NU + (j % NU)) * 3;
      pos.setXYZ(i * (NU + 1) + j, C.pos[k], C.pos[k + 1], C.pos[k + 2]);
    }
    pos.needsUpdate = true; uv.needsUpdate = true;
    this.bodyGeo.computeVertexNormals();

    // creux de la bouche, côté bas
    const top = f[NV];
    const lp = this.lowCap.getAttribute('position') as THREE.BufferAttribute;
    for (let j = 0; j <= NU; j++) { const k = NV * (NU + 1) + j; lp.setXYZ(j, pos.getX(k), pos.getY(k), pos.getZ(k)); }
    v2.set(0, -0.1, 0.02).applyQuaternion(top.q).add(top.p);
    lp.setXYZ(NU + 1, v2.x, v2.y, v2.z);
    lp.needsUpdate = true; this.lowCap.computeBoundingSphere();

    this.neck.position.copy(top.p);
    this.neck.quaternion.copy(top.q);
    this.hinge.rotation.x = -P.open * 0.62;

    // ---- haut de la tête (repère local de la bouche) ----
    const hp = this.headGeo.getAttribute('position') as THREE.BufferAttribute;
    const hu = this.headGeo.getAttribute('uv') as THREE.BufferAttribute;
    const up = this.upCap.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= NH; i++) {
      const v = i / NH, phi = v * Math.PI / 2;
      const sc = Math.pow(Math.max(0, Math.cos(phi)), 0.75);
      const fw = Math.sin(phi * 2) * 0.02;
      for (let j = 0; j <= NU; j++) {
        const th = -Math.PI + (j / NU) * Math.PI * 2;
        const y = UH * Math.sin(phi) + (1 - v) * (1 - v) * mouthDy(th, P.smile, P.asym);
        const k = i * (NU + 1) + j;
        hp.setXYZ(k, RIM_X * sc * Math.sin(th), y, RIM_Z * sc * Math.cos(th) + fw);
        hu.setXY(k, (j / NU) * 2.5 * Math.max(sc, 0.3), v * 0.75);
        if (i === 0) up.setXYZ(j, RIM_X * Math.sin(th), y, RIM_Z * Math.cos(th));
      }
    }
    up.setXYZ(NU + 1, 0, 0.09, 0.02);
    hp.needsUpdate = true; hu.needsUpdate = true; up.needsUpdate = true;
    this.headGeo.computeVertexNormals();
    this.upCap.computeBoundingSphere();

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
      e.pupil.scale.set(P.pupil, P.pupil, 0.3);
      e.setLid(P.lid + (i === 1 ? P.lidAsym : -P.lidAsym * 0.3), P.lidTilt);
      const b = this.brows[i];
      b.position.y = 0.615 + P.brow * 0.045 + (i === 1 ? P.browAsym * 0.04 : 0);
      b.rotation.z = e.side * P.browTilt * 0.45;
    });

    // ---- bras ----
    const sf = f[ROW_SHOULDER];
    const rxS = keys(ROW_SHOULDER / NV, RX);
    for (let i = 0; i < 2; i++) {
      const a = this.arms[i], hpz = P.hands[i], s = a.side;
      const S = v1.set(s * (rxS - 0.07), 0.03, -0.03).applyQuaternion(sf.q).add(sf.p).clone();
      const out = new THREE.Vector3(s, 0, 0).applyQuaternion(sf.q);
      const T = hpz.pos.clone().applyQuaternion(sf.q).add(sf.p);
      const pole = new THREE.Vector3(s * 0.9, -0.55, -0.6).applyQuaternion(sf.q);
      a.update(S, out, T, pole, hpz.palm.clone().applyQuaternion(sf.q), hpz.dir.clone().applyQuaternion(sf.q), dt, this.slack);
      a.hand.pose(hpz.curl, hpz.spread, t);
    }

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
