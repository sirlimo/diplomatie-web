// Un personnage en carton prêt à jouer dans le monde (carte, palais, conférence de presse) :
// la découpe, ses accessoires collés et son badge, animés image par image comme dans le banc d'essai.
import * as THREE from 'three';
import type { PuppetCfg } from '@diplo/shared';
import { Cutout, StickerMesh, ST_THICK, THICK } from './Cutout';
import { CHARACTERS, type CharDef, type Emotion, type Face } from './characters';
import { S } from './sketch';
import { buildBadge } from './badge';
import { STICKERS, bbox } from './stickers';
import { drawFlag, mapColor, type PowerId } from './flags';

/** mouvements image par image (10 images/s), comme en animation papier */
export const STEP = 1 / 10;
export const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const SDEF = new Map(STICKERS.map((d) => [d.id, d]));
const strHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export const charDef = (id: string): CharDef => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

/** Personnage par défaut (bots, joueurs qui n'ont pas encore fait le leur) : tiré au sort, mais toujours le même pour une partie. */
export function defaultPuppet(power: string, seed = ''): PuppetCfg {
  const h = strHash(`${seed}|${power}`);
  const def = CHARACTERS[h % CHARACTERS.length];
  const hats = STICKERS.filter((s) => s.cat === 'chapeaux');
  const stickers = (h >>> 8) % 3 === 0 ? [] : [{ id: hats[(h >>> 12) % hats.length].id, x: 0, y: def.hatY, s: 1, r: 0 }];
  return { char: def.id, stickers };
}

/** Pose du carton selon l'émotion et la parole (une pose par image de l'animation). */
export function boardPose(t: number, talk: number, emotion: Emotion) {
  // au repos le carton ne bouge pas (seul le trait vibre) ; il ne s'anime que quand on parle.
  const m = talk;
  const k = { x: 0, y: 0, rx: 0, ry: m * 0.14 * Math.sin(t * 1.3), rz: 0 };
  k.y += m * 0.03 * Math.abs(Math.sin(t * 9)); k.rz += m * 0.035 * Math.sin(t * 3.1); k.rx += m * 0.03 * Math.sin(t * 4.7);
  switch (emotion) {
    case 'joie': k.y += m * 0.035 * Math.abs(Math.sin(t * 5)); k.rz += m * 0.06 * Math.sin(t * 2.5); break;
    case 'colere': k.rx -= 0.07; k.x += m * 0.014 * Math.sin(t * 31); k.rz += m * 0.014 * Math.sin(t * 27); break;
    case 'tristesse': k.rx -= 0.05; k.y -= 0.05; k.rz += 0.06; k.ry *= 0.3; break;
    case 'surprise': k.y += 0.04; k.rx += 0.07; break;
    case 'mefiance': k.ry += 0.45; k.rz -= 0.04; break;
    case 'rire': k.rx += 0.04; k.y += m * 0.045 * Math.abs(Math.sin(t * 8)); k.rz += m * 0.09 * Math.sin(t * 8); break;
  }
  return k;
}

/** Parole simulée (syllabes et pauses) quand on sait seulement que quelqu'un parle. */
export class Babble {
  private syl = { start: 0, dur: 0.15, amp: 0, left: 0, pauseUntil: 0 };
  level(t: number) {
    const s = this.syl;
    if (t < s.pauseUntil) return 0;
    if (t > s.start + s.dur) {
      if (s.left <= 0) { s.left = 4 + Math.floor(Math.random() * 9); s.pauseUntil = t + 0.25 + Math.random() * 0.45; return 0; }
      Object.assign(s, { start: t + Math.random() * 0.05, dur: 0.1 + Math.random() * 0.14, amp: 0.45 + Math.random() * 0.55, left: s.left - 1 });
    }
    const ph = (t - s.start) / s.dur;
    return ph < 0 ? 0 : s.amp * Math.pow(Math.sin(Math.PI * ph), 0.7);
  }
}

/** Ce qui pilote le personnage à chaque image. */
export interface PuppetDrive {
  /** niveau de voix 0..1, ou true : « il parle » (syllabes simulées) */
  talk?: number | boolean;
  emotion?: Emotion;
  /** il se déplace : petits sauts saccadés, comme une figurine qu'on promène à la main */
  walk?: number;
  /** rotation en plus (se tourner vers celui qui parle) */
  yaw?: number;
}

export class Puppet {
  /** pivot au pied de la découpe */
  root = new THREE.Group();
  cut = new Cutout();
  private stickers: StickerMesh[] = [];
  private babble = new Babble();
  private talkAvg = 0;
  private lastStep = -1;
  private blinkAt = 1 + Math.random() * 3;
  private blinkUntil = 0;
  private lookAt = 0;
  private look = 0;
  private face: Face = { emo: 'neutre', mouth: 0, blink: false, look: 0 };
  private seed = Math.random() * 1000;

  constructor(public cfg: PuppetCfg, public power: string) {
    this.cut.setCharacter(charDef(cfg.char));
    this.root.add(this.cut.root);
    const col = mapColor(power as PowerId);
    const z: number[] = [];
    const placed = cfg.stickers.filter((p) => SDEF.has(p.id)).map((p) => ({ p, m: new StickerMesh(SDEF.get(p.id)!, col) }));
    const radius = (e: (typeof placed)[number]) => { const b = bbox(e.m.def); return Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.5 * e.p.s; };
    // collés à plat sur la feuille ; empilés seulement là où ils se chevauchent
    placed.forEach((e, i) => {
      let zi = THICK / 2 + 0.0018;
      for (let j = 0; j < i; j++) if (Math.hypot(placed[j].p.x - e.p.x, placed[j].p.y - e.p.y) < radius(placed[j]) + radius(e)) zi = Math.max(zi, z[j] + ST_THICK + 0.0006);
      z.push(zi);
      e.m.group.position.set(e.p.x * S, e.p.y * S, zi);
      e.m.group.rotation.set(0, 0, e.p.r);
      e.m.group.scale.set(e.p.s, e.p.s, 1);
      this.cut.board.add(e.m.group);
      this.stickers.push(e.m);
    });
    this.cut.slots.badge.add(buildBadge(drawFlag(power as PowerId)));
    this.tick(0, 0, {});
  }

  /** Avance l'animation ; ne refait la pose et le dessin qu'à chaque nouvelle image (10 par seconde). */
  tick(t: number, dt: number, d: PuppetDrive) {
    const emotion = d.emotion ?? 'neutre';
    const lv = d.talk === true ? this.babble.level(t) : typeof d.talk === 'number' ? d.talk : 0;
    this.talkAvg += (lv - this.talkAvg) * (1 - Math.exp(-(lv > this.talkAvg ? 6 : 0.7) * dt));
    const step = Math.floor(t / STEP);
    if (step === this.lastStep) return;
    this.lastStep = step;
    const walk = d.walk ?? 0;
    const k = boardPose(step * STEP, Math.min(1, this.talkAvg * 2), emotion);
    const jm = Math.min(1, Math.max(this.talkAvg * 3, walk));
    const j = (n: number, a: number) => (hash(step * 13 + n + this.seed) - 0.5) * a * jm;
    // en marche : petits bonds d'une image à l'autre et balancement de côté
    const hop = walk * 0.09 * Math.abs(Math.sin(step * 1.7));
    const sway = walk * 0.07 * Math.sin(step * 1.7);
    this.cut.root.position.set(k.x + j(1, 0.006), k.y + hop + j(2, 0.006), 0);
    this.cut.root.rotation.set(k.rx + j(3, 0.012) - walk * 0.06, k.ry + (d.yaw ?? 0) + j(4, 0.02), k.rz + sway + j(5, 0.012));
    const f = this.face;
    f.emo = emotion;
    f.mouth = lv < 0.08 ? 0 : lv < 0.3 ? 1 : lv < 0.6 ? 2 : 3;
    if (t > this.blinkAt) { this.blinkUntil = t + 0.15; this.blinkAt = t + 2.5 + Math.random() * 3.5; }
    f.blink = t < this.blinkUntil;
    if (t > this.lookAt) { this.look = [0, 0, -0.5, 0.5][Math.floor(Math.random() * 4)]; this.lookAt = t + 1 + Math.random() * 2.5; }
    f.look = emotion === 'mefiance' ? -0.9 : this.look;
    // le trait ne « bout » que quand il bouge (moins de dessins quand tout le monde est immobile)
    const boil = jm > 0.05 ? Math.floor(t / 0.125) % 3 : 0;
    this.cut.draw(f, boil, t);
    for (const s of this.stickers) s.draw(boil);
  }

  dispose() {
    for (const s of this.stickers) s.dispose();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.geometry.dispose(); }
    });
  }
}

/** Correspondance émotes → expressions du carton. */
export const EMOTE_EMOTION: Record<string, Emotion> = {
  wave: 'joie', handshake: 'joie', bow: 'neutre', cheers: 'rire', laugh: 'rire', think: 'mefiance', angry: 'colere', punch: 'colere',
};
