// Poses cibles par émotion. Chaque fonction écrit dans `P` (déjà remise au neutre),
// `t` est le temps (s) pour les mouvements continus, `talk` l'énergie de parole lissée 0..1.
import type { Pose, HandPose } from './Muppet';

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

function hand(h: HandPose, x: number, y: number, z: number, palm: [number, number, number], dir: [number, number, number], curl: number, spread = 0.3) {
  h.pos.set(x, y, z); h.palm.set(...palm).normalize(); h.dir.set(...dir).normalize(); h.curl = curl; h.spread = spread;
}

export function resetPose(P: Pose) {
  Object.assign(P, {
    pitch: 0, roll: 0, yaw: 0, headTilt: 0, headTurn: 0, headRoll: 0, bob: 0, open: 0.07, smile: 0.15, asym: 0,
    lid: 0.08, lidTilt: 0, lidAsym: 0, brow: 0, browTilt: 0, browAsym: 0, lookX: 0, lookY: 0, pupil: 1,
  });
  for (let i = 0; i < 2; i++) { const s = i === 0 ? -1 : 1; hand(P.hands[i], s * 0.38, -0.45, 0.42, [0, -1, 0.1], [s * 0.15, 0, 1], 0.35); }
}

export function emotionPose(e: Emotion, P: Pose, t: number, talk: number) {
  resetPose(P);
  // vie de base : respiration, balancement, regard qui flâne
  P.bob = 0.008 * Math.sin(t * 1.7);
  P.roll = 0.03 * Math.sin(t * 0.7);
  P.yaw = 0.08 * Math.sin(t * 0.43);
  P.lookX = 0.25 * Math.sin(t * 0.31) * Math.sin(t * 0.17);
  const [R, L] = P.hands;
  switch (e) {
    case 'neutre': break;
    case 'joie':
      Object.assign(P, { pitch: -0.12, smile: 0.95, brow: 0.6, browTilt: -0.25, lid: 0.22, lidTilt: -0.2, bob: 0.03 * Math.abs(Math.sin(t * 5)) });
      hand(R, -0.64, 0.12 + 0.05 * Math.sin(t * 5), 0.28, [0.2, 0.2, 1], [-0.35, 1, 0.1], 0.05, 1);
      hand(L, 0.64, 0.12 + 0.05 * Math.sin(t * 5 + 1), 0.28, [-0.2, 0.2, 1], [0.35, 1, 0.1], 0.05, 1);
      break;
    case 'colere':
      Object.assign(P, { pitch: 0.22, headTilt: 0.12, smile: -0.75, brow: -0.7, browTilt: 1, lid: 0.38, lidTilt: 1, roll: 0.03 * Math.sin(t * 23), pupil: 0.8 });
      hand(R, -0.3, -0.22 + 0.035 * Math.sin(t * 19), 0.45, [0.3, -0.2, -1], [0, 0.3, 1], 1);
      hand(L, 0.3, -0.22 + 0.035 * Math.sin(t * 19 + 2), 0.45, [-0.3, -0.2, -1], [0, 0.3, 1], 1);
      break;
    case 'tristesse':
      Object.assign(P, { pitch: 0.34, headTilt: 0.3, smile: -0.95, brow: 0.25, browTilt: -1, lid: 0.5, lidTilt: -0.9, lookY: -0.6, yaw: 0.04 * Math.sin(t * 0.4), roll: 0.02 * Math.sin(t * 0.5) });
      hand(R, -0.3, -0.47, 0.34, [0, -1, 0], [0.2, -0.4, 1], 0.25);
      hand(L, 0.3, -0.47, 0.34, [0, -1, 0], [-0.2, -0.4, 1], 0.25);
      break;
    case 'surprise':
      Object.assign(P, { pitch: -0.16, headTilt: -0.06, open: 0.55, smile: 0.1, brow: 1, browTilt: -0.15, lid: 0, pupil: 0.62 });
      hand(R, -0.3, 0.42, 0.34, [1, 0, -0.3], [0.1, 1, 0.25], 0, 1);
      hand(L, 0.3, 0.42, 0.34, [-1, 0, -0.3], [-0.1, 1, 0.25], 0, 1);
      break;
    case 'mefiance':
      Object.assign(P, { pitch: -0.05, yaw: 0.3, headTurn: -0.25, smile: -0.25, asym: 0.9, brow: -0.15, browTilt: 0.45, browAsym: 0.6, lid: 0.45, lidAsym: 0.3, lookX: -0.75 + 0.1 * Math.sin(t * 0.9) });
      hand(R, -0.06, 0.2, 0.42, [0.2, 0.3, -1], [0.3, 1, 0], 0.75, 0.2);   // main au menton
      hand(L, 0.36, -0.5, 0.36, [0, -1, 0], [-0.1, 0, 1], 0.4);
      break;
    case 'rire':
      Object.assign(P, { pitch: -0.12 + 0.05 * Math.sin(t * 12), headTilt: 0.05, open: 0.3 + 0.35 * Math.abs(Math.sin(t * 11)), smile: 1, brow: 0.4, browTilt: -0.3, lid: 0.72, lidTilt: -0.35, bob: 0.025 * Math.abs(Math.sin(t * 11)), roll: 0.05 * Math.sin(t * 3) });
      hand(R, -0.22, -0.32, 0.46, [0.2, 0, -1], [1, 0.2, 0.2], 0.2, 0.6);   // mains sur le ventre
      hand(L, 0.22, -0.32, 0.46, [-0.2, 0, -1], [-1, 0.2, 0.2], 0.2, 0.6);
      break;
  }
  // parole : la tête accompagne les syllabes, une main ponctue le discours
  if (talk > 0.02 && e !== 'rire') {
    P.headTilt += 0.06 * Math.sin(t * 7) * talk;
    if (e === 'neutre' || e === 'joie' || e === 'colere') {
      const g = talk * (0.6 + 0.4 * Math.sin(t * 3.1));
      const h = L;
      if (e === 'neutre') hand(h, 0.42 + 0.06 * Math.sin(t * 2.3) * g, -0.38 + 0.3 * g + 0.05 * Math.sin(t * 6.5) * g, 0.42, [-0.4, 1, 0.3], [-0.3, 0.3, 1], 0.15, 0.7);
      if (e === 'colere') h.pos.y += 0.12 * Math.max(0, Math.sin(t * 8)) * talk;
      if (e === 'neutre' && Math.sin(t * 0.37) > 0.2) hand(R, -0.42 - 0.05 * Math.sin(t * 2.9) * g, -0.4 + 0.25 * g, 0.42, [0.4, 1, 0.3], [0.3, 0.3, 1], 0.2, 0.6);
    }
  }
  // gabarit agrandi (corps plus haut, bras plus longs) : on étire les cibles des mains
  for (const h of P.hands) { h.pos.x *= 1.18; h.pos.y = h.pos.y * 1.25 - 0.05; h.pos.z *= 1.1; }
}
