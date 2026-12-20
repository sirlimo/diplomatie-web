// Intérieur d'un palais des congrès (vue de face, table de négociation), décorable par son propriétaire.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { PALACE_SIZE, POWER_INFO, type Avatar, type PalaceConfig, type PalaceItem, type Power, type PuppetCfg } from '@diplo/shared';
import { PuppetModel } from './PuppetModel';
import { EMOTE_EMOTION } from '../carton/puppet';
import { voice } from '../voice';

const W = PALACE_SIZE.w, D = PALACE_SIZE.d, H = 3.4;

function floorTexture(kind: PalaceConfig['floor']) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  if (kind === 'damier') {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { ctx.fillStyle = (i + j) % 2 ? '#1f1f22' : '#efe9dc'; ctx.fillRect(i * 32, j * 32, 32, 32); }
  } else if (kind === 'marbre') {
    ctx.fillStyle = '#ece8e1'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(120,120,130,0.35)';
    for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.moveTo(Math.random() * 256, 0); ctx.bezierCurveTo(Math.random() * 256, 90, Math.random() * 256, 170, Math.random() * 256, 256); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0,0,0,0.08)'; for (let i = 0; i <= 256; i += 64) { ctx.strokeRect(i, 0, 0, 256); ctx.strokeRect(0, i, 256, 0); }
  } else if (kind === 'pierre') {
    ctx.fillStyle = '#9a958b'; ctx.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { ctx.fillStyle = `hsl(35,8%,${48 + Math.random() * 12}%)`; ctx.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28); }
  } else {
    for (let j = 0; j < 16; j++) { ctx.fillStyle = `hsl(28,${45 + (j % 3) * 5}%,${32 + (j % 4) * 3}%)`; ctx.fillRect(0, j * 16, 256, 15); }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let j = 0; j < 16; j++) ctx.fillRect(((j * 97) % 256), j * 16, 2, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2.3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const S = ({ c, e }: { c: string; e?: string }) => <meshStandardMaterial color={c} flatShading emissive={e ?? '#000'} emissiveIntensity={e ? 0.6 : 0} />;

export function PalaceItemModel({ item, color }: { item: Pick<PalaceItem, 'kind'>; color: string }) {
  switch (item.kind) {
    case 'table': return (
      <group>
        <mesh position={[0, 0.75, 0]} castShadow><cylinderGeometry args={[1.2, 1.2, 0.08, 10]} /><S c="#6b4226" /></mesh>
        <mesh position={[0, 0.38, 0]}><cylinderGeometry args={[0.12, 0.3, 0.72, 6]} /><S c="#4d2f1b" /></mesh>
        <mesh position={[0, 0.8, 0]}><cylinderGeometry args={[0.9, 0.9, 0.01, 10]} /><S c="#2f6b3f" /></mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2;
          return (
            <group key={i} position={[Math.sin(a) * 1.55, 0, Math.cos(a) * 1.55]} rotation-y={a}>
              <mesh position={[0, 0.45, 0]} castShadow><boxGeometry args={[0.42, 0.07, 0.42]} /><S c="#7a2e2e" /></mesh>
              <mesh position={[0, 0.8, 0.2]} castShadow><boxGeometry args={[0.42, 0.7, 0.06]} /><S c="#5a3520" /></mesh>
              <mesh position={[0, 0.22, 0]}><boxGeometry args={[0.36, 0.44, 0.36]} /><S c="#4d2f1b" /></mesh>
            </group>
          );
        })}
      </group>
    );
    case 'globe': return (
      <group>
        <mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.05, 0.22, 0.7, 6]} /><S c="#5b3a22" /></mesh>
        <mesh position={[0, 0.95, 0]} castShadow><icosahedronGeometry args={[0.32, 1]} /><S c="#3f7fb0" /></mesh>
        <mesh position={[0.1, 1.02, 0.2]}><icosahedronGeometry args={[0.15, 0]} /><S c="#6fa35a" /></mesh>
        <mesh position={[0, 0.95, 0]} rotation-x={0.4}><torusGeometry args={[0.38, 0.02, 4, 16]} /><S c="#c9a15b" /></mesh>
      </group>
    );
    case 'bookshelf': return (
      <group>
        <mesh position={[0, 1.1, 0]} castShadow><boxGeometry args={[1.6, 2.2, 0.4]} /><S c="#4d2f1b" /></mesh>
        {[0.4, 0.95, 1.5, 2.0].map((y) => [...Array(7)].map((_, i) => (
          <mesh key={`${y}${i}`} position={[-0.6 + i * 0.2, y, 0.12]}><boxGeometry args={[0.15, 0.38, 0.2]} /><S c={['#8c2f39', '#2f4b7c', '#2e6b4f', '#c9a15b', '#6b4f8c'][(i + y * 10) % 5 | 0]} /></mesh>
        )))}
      </group>
    );
    case 'plant': return (
      <group>
        <mesh position={[0, 0.25, 0]} castShadow><cylinderGeometry args={[0.25, 0.18, 0.5, 6]} /><S c="#b4643c" /></mesh>
        <mesh position={[0, 0.85, 0]}><cylinderGeometry args={[0.04, 0.05, 0.8, 5]} /><S c="#5b4330" /></mesh>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[Math.sin(i * 1.3) * 0.3, 1.25, Math.cos(i * 1.3) * 0.3]} rotation={[Math.cos(i * 1.3) * 0.8, 0, -Math.sin(i * 1.3) * 0.8]} castShadow>
            <coneGeometry args={[0.14, 0.7, 4]} /><S c="#2f7a46" />
          </mesh>
        ))}
      </group>
    );
    case 'flag': return (
      <group>
        <mesh position={[0, 1.2, 0]}><cylinderGeometry args={[0.03, 0.03, 2.4, 6]} /><S c="#c9a15b" /></mesh>
        <mesh position={[0.4, 2.0, 0]} castShadow><boxGeometry args={[0.8, 0.55, 0.02]} /><S c={color} /></mesh>
        <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.2, 0.25, 0.1, 6]} /><S c="#3b3326" /></mesh>
      </group>
    );
    case 'rug': return (
      <group>
        <mesh position={[0, 0.01, 0]} receiveShadow><boxGeometry args={[5, 0.02, 3.6]} /><S c="#7a2e2e" /></mesh>
        <mesh position={[0, 0.022, 0]}><boxGeometry args={[4.4, 0.01, 3.0]} /><S c="#a8463c" /></mesh>
        <mesh position={[0, 0.03, 0]}><boxGeometry args={[3.0, 0.01, 1.8]} /><S c="#c9a15b" /></mesh>
      </group>
    );
    case 'fireplace': return <Fireplace />;
    case 'portrait': return (
      <group position={[0, 1.7, 0]}>
        <mesh castShadow><boxGeometry args={[1.0, 1.3, 0.08]} /><S c="#c9a15b" /></mesh>
        <mesh position={[0, 0, 0.05]}><boxGeometry args={[0.8, 1.1, 0.02]} /><S c="#3b4a5a" /></mesh>
        <mesh position={[0, 0.1, 0.07]}><icosahedronGeometry args={[0.18, 0]} /><S c="#f0d2b0" /></mesh>
        <mesh position={[0, -0.3, 0.07]}><boxGeometry args={[0.5, 0.4, 0.02]} /><S c={color} /></mesh>
      </group>
    );
    case 'throne': return (
      <group>
        <mesh position={[0, 0.1, 0]}><boxGeometry args={[1.2, 0.2, 1.2]} /><S c="#7a2e2e" /></mesh>
        <mesh position={[0, 0.55, 0]} castShadow><boxGeometry args={[0.8, 0.16, 0.7]} /><S c="#8c2f39" /></mesh>
        <mesh position={[0, 1.2, -0.3]} castShadow><boxGeometry args={[0.8, 1.4, 0.12]} /><S c="#c9a15b" /></mesh>
        <mesh position={[0, 2.0, -0.3]}><coneGeometry args={[0.2, 0.3, 5]} /><S c="#e0b43c" /></mesh>
        <mesh position={[-0.42, 0.75, 0]}><boxGeometry args={[0.08, 0.3, 0.7]} /><S c="#c9a15b" /></mesh>
        <mesh position={[0.42, 0.75, 0]}><boxGeometry args={[0.08, 0.3, 0.7]} /><S c="#c9a15b" /></mesh>
      </group>
    );
    case 'chandelier': return (
      <group position={[0, H - 0.9, 0]}>
        <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.02, 0.02, 0.9, 4]} /><S c="#c9a15b" /></mesh>
        <mesh><torusGeometry args={[0.55, 0.04, 4, 12]} /><S c="#c9a15b" /></mesh>
        {[...Array(8)].map((_, i) => (
          <mesh key={i} position={[Math.sin((i / 8) * Math.PI * 2) * 0.55, 0.12, Math.cos((i / 8) * Math.PI * 2) * 0.55]}><coneGeometry args={[0.04, 0.14, 4]} /><S c="#fff4c2" e="#ffcc66" /></mesh>
        ))}
        <pointLight position={[0, -0.2, 0]} intensity={6} distance={9} color="#ffd9a0" />
      </group>
    );
    case 'statue': return (
      <group>
        <mesh position={[0, 0.4, 0]} castShadow><boxGeometry args={[0.6, 0.8, 0.6]} /><S c="#d8d2c4" /></mesh>
        <mesh position={[0, 1.15, 0]} castShadow><cylinderGeometry args={[0.15, 0.22, 0.7, 6]} /><S c="#e9e4d8" /></mesh>
        <mesh position={[0, 1.6, 0]} castShadow><icosahedronGeometry args={[0.15, 0]} /><S c="#e9e4d8" /></mesh>
        <mesh position={[0.22, 1.4, 0]} rotation-z={-0.8}><boxGeometry args={[0.08, 0.4, 0.08]} /><S c="#e9e4d8" /></mesh>
      </group>
    );
    case 'sofa': return (
      <group>
        <mesh position={[0, 0.3, 0]} castShadow><boxGeometry args={[1.8, 0.35, 0.8]} /><S c="#2f4b7c" /></mesh>
        <mesh position={[0, 0.7, -0.32]} castShadow><boxGeometry args={[1.8, 0.6, 0.16]} /><S c="#2f4b7c" /></mesh>
        <mesh position={[-0.92, 0.5, 0]}><boxGeometry args={[0.16, 0.45, 0.8]} /><S c="#263e66" /></mesh>
        <mesh position={[0.92, 0.5, 0]}><boxGeometry args={[0.16, 0.45, 0.8]} /><S c="#263e66" /></mesh>
      </group>
    );
  }
}

function Fireplace() {
  const fire = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => { if (fire.current) fire.current.intensity = 3 + Math.sin(clock.elapsedTime * 9) * 0.6 + Math.sin(clock.elapsedTime * 23) * 0.3; });
  return (
    <group>
      <mesh position={[0, 0.8, 0]} castShadow><boxGeometry args={[2.0, 1.6, 0.6]} /><S c="#9a958b" /></mesh>
      <mesh position={[0, 0.55, 0.22]}><boxGeometry args={[1.1, 0.9, 0.2]} /><S c="#1d1a17" /></mesh>
      <mesh position={[0, 0.3, 0.3]}><coneGeometry args={[0.2, 0.45, 5]} /><S c="#ff8a2a" e="#ff6a00" /></mesh>
      <mesh position={[0, 1.65, 0.05]}><boxGeometry args={[2.3, 0.12, 0.75]} /><S c="#7d776c" /></mesh>
      <pointLight ref={fire} position={[0, 0.5, 0.7]} color="#ff9a40" intensity={3} distance={6} />
    </group>
  );
}

/** Plaque nominative posée sur la table, devant chaque personnage. */
const plateCache = new Map<string, THREE.CanvasTexture>();
function plateTexture(title: string, sub: string, color: string) {
  const key = `${title}|${sub}|${color}`;
  const hit = plateCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f6f0e1'; g.fillRect(0, 0, 512, 160);
  g.fillStyle = color; g.fillRect(0, 0, 512, 16); g.fillRect(0, 144, 512, 16);
  g.fillStyle = '#1d1608'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 54px Cinzel, Georgia, serif'; g.fillText(title, 256, 66, 480);
  g.font = '500 32px Inter, system-ui, sans-serif'; g.fillStyle = '#5a4a36'; g.fillText(sub, 256, 116, 480);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  plateCache.set(key, t);
  return t;
}

const SEAT_GAP = 1.5;            // écart entre deux personnages autour de la table
const TABLE = { z: 0.55, h: 0.78, d: 1.0 };
const SIT_Y = TABLE.h - 0.66;    // pied de la découpe : le bas du buste est caché par la table
const POP_S = 0.55;              // durée de l'apparition (pop-up), en secondes

interface CastEntry { a: Avatar; since: number; leftAt?: number }

/** Les présents autour de la table, avec leur arrivée et leur départ (le temps de les faire apparaître et disparaître). */
function useCast(avatars: Avatar[]) {
  const [cast, setCast] = useState<Map<string, CastEntry>>(new Map());
  const sids = avatars.map((a) => a.sid).sort().join(',');
  useEffect(() => {
    const now = performance.now() / 1000;
    setCast((prev) => {
      const next = new Map(prev);
      for (const a of avatars) {
        const e = next.get(a.sid);
        next.set(a.sid, e && !e.leftAt ? { ...e, a } : { a, since: now });
      }
      for (const [sid, e] of next) if (!avatars.some((a) => a.sid === sid) && !e.leftAt) next.set(sid, { ...e, leftAt: now });
      return next;
    });
    const t = setTimeout(() => setCast((prev) => {
      const next = new Map(prev);
      for (const [sid, e] of next) if (e.leftAt && performance.now() / 1000 - e.leftAt > POP_S) next.delete(sid);
      return next;
    }), POP_S * 1000 + 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sids]);
  // positions, émotes et paroles à jour sans attendre une arrivée ou un départ
  return [...cast.values()].map((e) => ({ ...e, a: avatars.find((a) => a.sid === e.a.sid) ?? e.a }));
}

function Seat({ entry, x, puppet, isMe, speakerX }: { entry: CastEntry; x: number; puppet: PuppetCfg; isMe: boolean; speakerX: React.MutableRefObject<number | null> }) {
  const g = useRef<THREE.Group>(null);
  const pop = useRef<THREE.Group>(null);
  const aRef = useRef(entry.a); aRef.current = entry.a;
  const leftRef = useRef(entry.leftAt); leftRef.current = entry.leftAt;
  const info = POWER_INFO[entry.a.power];
  const plate = useMemo(() => plateTexture(info.name, entry.a.name, info.color), [info, entry.a.name]);
  useFrame(({ clock }, dt) => {
    if (!g.current || !pop.current) return;
    g.current.position.x += (x - g.current.position.x) * Math.min(1, dt * 5);
    // apparition façon livre animé : le personnage se relève d'un coup, image par image
    const now = clock.elapsedTime, t = performance.now() / 1000;
    const k = leftRef.current ? 1 - Math.min(1, (t - leftRef.current) / POP_S) : Math.min(1, (t - entry.since) / POP_S);
    const stepped = Math.round(k * 6) / 6;
    const over = k < 1 && !leftRef.current ? Math.sin(stepped * Math.PI) * 0.25 : 0;
    pop.current.rotation.x = -(1 - stepped) * 1.45 + over;
    pop.current.visible = stepped > 0.01;
    void now;
  });
  const drive = (_t: number) => {
    const a = aRef.current;
    const age = a.emote ? (Date.now() - a.emote.at) / 1000 : 99;
    const sx = speakerX.current;
    const talking = isMe ? voice.level() : !!a.speaking;
    // on se tourne un peu vers celui qui parle
    const yaw = sx !== null && !talking && g.current ? Math.atan2(sx - g.current.position.x, 3.2) * 0.55 : 0;
    return { talk: talking, emotion: age < 2.6 ? EMOTE_EMOTION[a.emote!.kind] : undefined, yaw };
  };
  return (
    <group ref={g} position={[x, 0, 0]}>
      {/* fauteuil à haut dossier, aux couleurs du pays */}
      <mesh position={[0, 0.95, -0.42]} castShadow><boxGeometry args={[1.05, 1.9, 0.12]} /><meshStandardMaterial color={info.color} roughness={0.7} /></mesh>
      <mesh position={[0, 1.93, -0.42]} castShadow><boxGeometry args={[1.15, 0.1, 0.16]} /><meshStandardMaterial color="#c9a15b" metalness={0.5} roughness={0.4} /></mesh>
      <group ref={pop} position={[0, SIT_Y, 0]}>
        <PuppetModel cfg={puppet} power={entry.a.power} drive={drive} />
      </group>
      {/* plaque nominative */}
      <mesh position={[0, TABLE.h + 0.09, TABLE.z + TABLE.d / 2 - 0.12]} rotation-x={-0.35} castShadow>
        <boxGeometry args={[0.8, 0.25, 0.02]} />
        <meshStandardMaterial attach="material-0" color="#e9dcc0" /><meshStandardMaterial attach="material-1" color="#e9dcc0" />
        <meshStandardMaterial attach="material-2" color="#e9dcc0" /><meshStandardMaterial attach="material-3" color="#e9dcc0" />
        <meshStandardMaterial attach="material-4" map={plate} roughness={0.8} /><meshStandardMaterial attach="material-5" color="#e9dcc0" />
      </mesh>
      {isMe && <mesh position={[0, TABLE.h + 0.012, TABLE.z - 0.05]} rotation-x={-Math.PI / 2}><ringGeometry args={[0.3, 0.36, 24]} /><meshBasicMaterial color="#ffe17a" transparent opacity={0.85} /></mesh>}
    </group>
  );
}

/** Intérieur d'un palais, en vue de face : la table de négociation et les personnages en carton de ceux qui sont là. */
export function PalaceRoom({ owner, config, avatars, mySid, editing, placing, onPlace, onRemove, puppets }: {
  owner: Power; config: PalaceConfig; avatars: Avatar[]; mySid?: string; editing: boolean; placing: PalaceItem['kind'] | null;
  onPlace: (x: number, z: number) => void; onRemove: (index: number) => void; onExit: () => void;
  puppets: (p: Power) => PuppetCfg;
}) {
  const tex = useMemo(() => floorTexture(config.floor), [config.floor]);
  const color = POWER_INFO[owner].color;
  const cast = useCast(avatars);
  // le maître des lieux au centre, les invités de part et d'autre (dans l'ordre d'arrivée)
  const order = [...cast].sort((a, b) => (a.a.power === owner ? -1 : b.a.power === owner ? 1 : a.since - b.since));
  const slots = order.map((_, i) => (i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.ceil(i / 2)));
  const lo = Math.min(0, ...slots), hi = Math.max(0, ...slots);
  const xs = slots.map((s) => (s - (lo + hi) / 2) * SEAT_GAP);
  const tableW = Math.max(3.4, (hi - lo + 1) * SEAT_GAP + 0.6);
  const speakerX = useRef<number | null>(null);
  const live = order.filter((e) => !e.leftAt);
  const speaking = live.findIndex((e) => e.a.speaking);
  speakerX.current = speaking >= 0 ? xs[order.indexOf(live[speaking])] : null;

  // caméra fixe, de face ; elle recule quand il y a du monde à la table
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: { enabled: boolean; target: THREE.Vector3 } | null };
  useEffect(() => {
    if (!controls) return;
    controls.enabled = false;
    return () => { controls.enabled = true; };
  }, [controls]);
  const mouse = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const f = (e: PointerEvent) => { mouse.current = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 }; };
    addEventListener('pointermove', f);
    return () => removeEventListener('pointermove', f);
  }, []);
  const camZ = useRef(7);
  const size = useThree((st) => st.size);
  useFrame((_, dt) => {
    // le panneau de droite cache ~400 px : on cadre la table dans la partie visible
    const side = Math.min(0.45, 400 / Math.max(1, size.width));
    const half = Math.max(2.4, tableW / 2 + 0.6);
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const visW = Math.tan(fov / 2) * Math.max(0.5, camera.aspect * (1 - side));
    const want = Math.max(4.2, half / visW + TABLE.z);
    camZ.current += (want - camZ.current) * Math.min(1, dt * 3);
    const dist = camZ.current;
    const shift = Math.tan(fov / 2) * camera.aspect * dist * side;
    camera.position.set(shift + mouse.current.x * 0.5, 1.75 - mouse.current.y * 0.2, dist);
    camera.lookAt(shift, 1.25, 0);
    controls?.target.set(shift, 1.25, 0);
  });

  const onFloor = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (editing && placing) onPlace(e.point.x, e.point.z);
  };
  // la grande table et le tapis remplacent ceux du décor ; le reste du décor reste derrière les personnages
  const decor = config.items.map((it, i) => ({ it, i })).filter(({ it }) => it.kind !== 'table' && it.kind !== 'rug' && (it.z < -1.2 || Math.abs(it.x) > tableW / 2 + 0.8));
  return (
    <group>
      <color attach="background" args={['#14110e']} />
      <ambientLight intensity={0.5} color="#ffe8c8" />
      <hemisphereLight args={['#fff1dc', '#3a2020', 0.5]} />
      <directionalLight position={[2.5, 6, 6]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0005}
        shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={5} shadow-camera-bottom={-1} />
      <directionalLight position={[-4, 3, 4]} intensity={0.5} color="#bcd4ff" />
      <mesh rotation-x={-Math.PI / 2} receiveShadow onClick={onFloor} userData={{ floor: true }}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={tex} roughness={config.floor === 'marbre' ? 0.25 : 0.8} />
      </mesh>
      {/* murs */}
      <mesh position={[0, H / 2, -D / 2]} receiveShadow><boxGeometry args={[W, H, 0.2]} /><meshStandardMaterial color={config.wall} /></mesh>
      <mesh position={[-W / 2, H / 2, 0]} receiveShadow><boxGeometry args={[0.2, H, D]} /><meshStandardMaterial color={config.wall} /></mesh>
      <mesh position={[W / 2, H / 2, 0]} receiveShadow><boxGeometry args={[0.2, H, D]} /><meshStandardMaterial color={config.wall} /></mesh>
      <mesh position={[0, 0.5, -D / 2 + 0.12]}><boxGeometry args={[W, 1, 0.05]} /><meshStandardMaterial color="#4d2f1b" /></mesh>
      <mesh position={[0, H - 0.1, -D / 2 + 0.12]}><boxGeometry args={[W, 0.2, 0.08]} /><meshStandardMaterial color="#c9a15b" /></mesh>
      {[-4, 4].map((x) => (
        <group key={x} position={[x, 2.1, -D / 2 + 0.12]}>
          <mesh><boxGeometry args={[1.6, 1.8, 0.04]} /><meshStandardMaterial color="#cfe3f2" emissive="#9cc8e8" emissiveIntensity={0.35} /></mesh>
          <mesh position={[0, 0, 0.03]}><boxGeometry args={[0.06, 1.8, 0.02]} /><meshStandardMaterial color="#c9a15b" /></mesh>
        </group>
      ))}
      {decor.map(({ it, i }) => (
        <group key={i} position={[it.x, 0, it.z]} rotation-y={it.rot}
          onClick={(e) => { if (editing && !placing) { e.stopPropagation(); onRemove(i); } else if (editing && placing) { e.stopPropagation(); onPlace(e.point.x, e.point.z); } }}>
          <PalaceItemModel item={it} color={color} />
        </group>
      ))}
      {/* tapis et longue table de négociation */}
      <mesh position={[0, 0.01, 0.3]} receiveShadow><boxGeometry args={[tableW + 1.6, 0.02, 3.2]} /><meshStandardMaterial color="#7a2e2e" /></mesh>
      <group position={[0, 0, TABLE.z]}>
        <mesh position={[0, TABLE.h - 0.04, 0]} castShadow receiveShadow><boxGeometry args={[tableW, 0.08, TABLE.d]} /><meshStandardMaterial color="#6b4226" roughness={0.5} /></mesh>
        <mesh position={[0, TABLE.h - 0.4, TABLE.d / 2 - 0.04]} castShadow><boxGeometry args={[tableW - 0.1, 0.72, 0.05]} /><meshStandardMaterial color="#4d2f1b" /></mesh>
        <mesh position={[0, TABLE.h - 0.25, TABLE.d / 2 - 0.01]}><boxGeometry args={[tableW - 0.1, 0.06, 0.02]} /><meshStandardMaterial color="#c9a15b" metalness={0.6} roughness={0.3} /></mesh>
        <mesh position={[0, TABLE.h + 0.002, 0.05]} receiveShadow><boxGeometry args={[tableW - 0.3, 0.006, TABLE.d - 0.3]} /><meshStandardMaterial color="#2f5a3c" roughness={0.9} /></mesh>
      </group>
      {order.map((e, i) => (
        <Seat key={e.a.sid} entry={e} x={xs[i]} puppet={puppets(e.a.power)} isMe={e.a.sid === mySid} speakerX={speakerX} />
      ))}
    </group>
  );
}
