// Conférence de presse pendant la résolution : après chaque mouvement, les pays concernés montent à la tribune
// (leurs personnages en carton) et disent un mot. Les joueurs parlent dans leur micro (entendus de tous),
// les bots lisent leur petite phrase.
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { POWER_INFO, type Power, type PuppetCfg } from '@diplo/shared';
import type { SeqScene } from '../three/sequence';
import { PuppetModel } from '../three/PuppetModel';
import { drawFlag, type PowerId } from '../carton/flags';
import { voice } from '../voice';
import { pressVoice } from '../pressVoice';

const GAP = 1.75;
const DESK_H = 1.05;

function backdropTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 0, 512); grd.addColorStop(0, '#16254a'); grd.addColorStop(1, '#0c1530');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) {
    const x = col * 230 + (row % 2) * 115, y = 60 + row * 100;
    g.font = '700 34px Cinzel, Georgia, serif'; g.fillStyle = 'rgba(233,196,106,0.55)'; g.fillText('DIPLOMATIE', x, y);
    g.font = '28px serif'; g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillText('🕊', x, y + 34);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2);
  return t;
}

function lecternTexture(p: Power) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 300;
  const g = c.getContext('2d')!;
  g.fillStyle = POWER_INFO[p].color; g.fillRect(0, 0, 256, 300);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, 256, 18); g.fillRect(0, 282, 256, 18);
  const flag = drawFlag(p as PowerId).image as HTMLCanvasElement;
  g.fillStyle = '#f6f0e1'; g.fillRect(60, 56, 136, 92);
  g.drawImage(flag, 64, 60, 128, 84);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 30px Cinzel, Georgia, serif';
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 4;
  g.fillText(POWER_INFO[p].name, 128, 210, 236);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Lectern({ power, x, speaking, puppet, talk, emotion }: {
  power: Power; x: number; speaking: boolean; puppet: PuppetCfg; talk: () => number | boolean; emotion?: string;
}) {
  const tex = useMemo(() => lecternTexture(power), [power]);
  const g = useRef<THREE.Group>(null);
  const born = useRef(performance.now() / 1000);
  useFrame((_, dt) => {
    if (!g.current) return;
    g.current.position.x += (x - g.current.position.x) * Math.min(1, dt * 6);
    // arrivée à la tribune par saccades
    const k = Math.min(1, (performance.now() / 1000 - born.current) / 0.4);
    g.current.position.y = -(1 - Math.round(k * 5) / 5) * 1.6;
  });
  return (
    <group ref={g} position={[x, -1.6, 0]}>
      <group position={[0, DESK_H - 0.66, -0.1]}>
        <PuppetModel cfg={puppet} power={power} drive={() => ({ talk: talk(), emotion: emotion as never })} />
      </group>
      {/* pupitre */}
      <mesh position={[0, DESK_H / 2, 0.35]} castShadow receiveShadow>
        <boxGeometry args={[1.0, DESK_H, 0.5]} />
        <meshStandardMaterial attach="material-0" color="#2a2622" /><meshStandardMaterial attach="material-1" color="#2a2622" />
        <meshStandardMaterial attach="material-2" color="#3a332c" /><meshStandardMaterial attach="material-3" color="#2a2622" />
        <meshStandardMaterial attach="material-4" map={tex} roughness={0.6} /><meshStandardMaterial attach="material-5" color="#2a2622" />
      </mesh>
      {/* bouquet de micros */}
      {[-0.14, 0, 0.14].map((mx, i) => (
        <group key={i} position={[mx, DESK_H, 0.25]} rotation={[-0.5, 0, mx * 1.5]}>
          <mesh position={[0, 0.16, 0]}><cylinderGeometry args={[0.008, 0.008, 0.32, 6]} /><meshStandardMaterial color="#111" /></mesh>
          <mesh position={[0, 0.34, 0]}><sphereGeometry args={[0.035, 10, 8]} /><meshStandardMaterial color={['#222', '#c22', '#2a4fa0'][i]} roughness={0.5} /></mesh>
        </group>
      ))}
      {speaking && <pointLight position={[0, 2.9, 1.3]} intensity={9} distance={5} color="#fff3d6" />}
    </group>
  );
}

function Stage({ cast, speakers, puppets, emotions, talkOf }: {
  cast: Power[]; speakers: Power[]; puppets: (p: Power) => PuppetCfg; emotions: Partial<Record<Power, string>>; talkOf: (p: Power) => number | boolean;
}) {
  const tex = useMemo(() => backdropTexture(), []);
  const { camera } = useThree() as unknown as { camera: THREE.PerspectiveCamera };
  const flash = useRef<THREE.PointLight>(null);
  useFrame(({ clock }, dt) => {
    const half = Math.max(1.6, (cast.length * GAP) / 2 + 0.3);
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const want = Math.max(3.2, half / (Math.tan(fov / 2) * camera.aspect) + 0.7);
    camera.position.z += (want - camera.position.z) * Math.min(1, dt * 4);
    camera.position.y = 1.62; camera.lookAt(0, 1.38, 0);
    // flashs des photographes
    if (flash.current) {
      const t = clock.elapsedTime;
      const on = Math.sin(t * 7.3) > 0.97 || Math.sin(t * 4.1 + 2) > 0.985;
      flash.current.intensity = on ? 30 : 0;
      if (on) flash.current.position.set(Math.sin(t * 13) * 3, 1.2 + Math.cos(t * 7) * 0.4, 3);
    }
  });
  return (
    <>
      <color attach="background" args={['#0b1020']} />
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#fff1dc', '#202030', 0.6]} />
      <directionalLight position={[2, 5, 5]} intensity={1.6} castShadow />
      <pointLight ref={flash} intensity={0} distance={12} color="#ffffff" />
      <mesh position={[0, 2, -1.2]} receiveShadow><planeGeometry args={[16, 6]} /><meshStandardMaterial map={tex} roughness={0.9} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow><planeGeometry args={[16, 8]} /><meshStandardMaterial color="#3a1f22" roughness={0.9} /></mesh>
      {cast.map((p, i) => (
        <Lectern key={p} power={p} x={(i - (cast.length - 1) / 2) * GAP} speaking={speakers.includes(p)} puppet={puppets(p)}
          talk={() => (speakers.includes(p) ? talkOf(p) : 0)} emotion={emotions[p]} />
      ))}
    </>
  );
}

export function PressConference({ scene, turn, puppets, humans, names, my, speakingHumans, done, onDone }: {
  scene: SeqScene; turn: number; puppets: (p: Power) => PuppetCfg; humans: Power[];
  names: Partial<Record<Power, string>>; my: Power | null; speakingHumans: () => Set<Power>;
  /** ce joueur a-t-il dit qu'il avait fini ? */
  done: (p: Power) => boolean; onDone: () => void;
}) {
  const plan = scene.press!;
  const speakers = plan.turns[turn]?.powers ?? [];
  const bots = speakers.filter((p) => !humans.includes(p));
  // les bots disent leur phrase ; les joueurs ont la parole dans leur micro
  useEffect(() => {
    pressVoice.say(bots.map((p) => ({ power: p, text: plan.lines[p] ?? '' })));
    voice.setPress(speakers.filter((p) => humans.includes(p)));
    return () => { pressVoice.stop(); voice.setPress(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, turn]);
  const talkOf = (p: Power): number | boolean => {
    if (p === my) return voice.level();
    if (humans.includes(p)) return speakingHumans().has(p);
    return pressVoice.speaking.has(p);
  };
  const meUp = !!my && speakers.includes(my);
  return (
    <div className="press">
      <div className="press-head">
        <span className="live">● EN DIRECT</span>
        <strong>Conférence de presse</strong>
        <span className="press-title">{scene.title}</span>
        {pressVoice.available && (
          <button className="press-tts" title="Voix des bots" onClick={(e) => { pressVoice.setOn(!pressVoice.on); (e.currentTarget as HTMLButtonElement).textContent = pressVoice.on ? '🔊' : '🔇'; }}>
            {pressVoice.on ? '🔊' : '🔇'}
          </button>
        )}
      </div>
      <div className="press-stage">
        <Canvas key={plan.cast.join(',')} shadows camera={{ position: [0, 1.6, 5], fov: 32 }} dpr={[1, 2]}>
          <Stage cast={plan.cast} speakers={speakers} puppets={puppets} emotions={plan.emotions} talkOf={talkOf} />
        </Canvas>
        <div key={`${turn}`} className="press-flash" />
      </div>
      <div className="press-subs">
        {speakers.map((p) => (
          <div key={p} className="press-sub">
            <i style={{ background: POWER_INFO[p].color }} />
            <b>{POWER_INFO[p].name}{names[p] ? ` · ${names[p]}` : ''}</b>
            {humans.includes(p)
              ? <span>{done(p) ? '✅ a terminé' : p === my ? '🎙 À toi ! Réponds à la presse dans ton micro.' : '🎙 a la parole… (la conférence attend la fin de son intervention)'}{p === my && !done(p) && plan.lines[p] ? <em> Une idée : « {plan.lines[p]} »</em> : null}</span>
              : <span>« {plan.lines[p]} »</span>}
          </div>
        ))}
        {meUp && my && !done(my) && <button className="btn press-end" onClick={onDone}>✅ J’ai fini, fin de la conférence</button>}
        {meUp && !voice.enabled && <div className="press-hint">Active ton micro (🎙 en bas à droite) pour que tout le monde t’entende.</div>}
      </div>
    </div>
  );
}
