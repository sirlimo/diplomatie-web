// Diplomates (avatars), palais sur la carte, pigeons en vol, espaces fermés, caméra qui suit.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  EMOTES, FLIGHT_MS, LAND_H, MAP, PALACE_XZ, POWERS, POWER_INFO, PROVINCES, groundAt, zoneOwner,
  type Avatar, type GameState, type Pigeon, type Power,
} from '@diplo/shared';
import { socket } from '../api';
import { local } from '../localDiplomat';
import { ClothFlag } from './UnitModels';

// ---------- textures texte (noms, bulles) ----------
const texCache = new Map<string, { mat: THREE.SpriteMaterial; aspect: number }>();
export function textSprite(text: string, opts: { bg?: string; fg?: string; size?: number } = {}) {
  const key = `${text}|${opts.bg}|${opts.fg}|${opts.size}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const size = opts.size ?? 40;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = `600 ${size}px Inter, system-ui, sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + size;
  const h = Math.ceil(size * 1.6);
  c.width = w; c.height = h;
  ctx.font = font;
  if (opts.bg) {
    ctx.fillStyle = opts.bg;
    const r = h / 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, r);
    ctx.fill();
  }
  ctx.fillStyle = opts.fg ?? '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, depthTest: false });
  const res = { mat, aspect: w / h };
  texCache.set(key, res);
  return res;
}

function Label({ text, y, height = 0.22, bg = 'rgba(20,24,32,0.78)', fg = '#fff' }: { text: string; y: number; height?: number; bg?: string; fg?: string }) {
  const { mat, aspect } = useMemo(() => textSprite(text, { bg, fg }), [text, bg, fg]);
  return <sprite material={mat} position={[0, y, 0]} scale={[height * aspect, height, 1]} renderOrder={20} />;
}

// ---------- modèle de diplomate ----------
export function DiplomatModel({ color, walking, onSea, emote }: {
  color: string; walking: React.MutableRefObject<number>; onSea?: boolean; emote?: { kind: string; at: number };
}) {
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const emoteRef = useRef(emote);
  emoteRef.current = emote;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 9;
    const w = onSea ? 0 : walking.current;
    const e = emoteRef.current;
    const age = e ? (Date.now() - e.at) / 1000 : 99;
    const act = age < 2.6 ? e!.kind : null;
    let aL = Math.sin(t) * 0.7 * w, aR = -Math.sin(t) * 0.7 * w, aLz = 0.12, aRz = -0.12, bow = 0;
    if (act === 'wave') { aR = -2.6; aRz = -0.3 + Math.sin(age * 14) * 0.45; }
    if (act === 'cheers') { aR = -2.2; aL = -2.2; aRz = 0.2; aLz = -0.2; }
    if (act === 'bow') { bow = Math.sin(Math.min(1, age / 0.6) * Math.PI / 2) * 0.7 * (age < 2 ? 1 : Math.max(0, (2.6 - age) / 0.6)); aL = 0.3; aR = -1.2; aRz = 0.6; }
    if (act === 'handshake') { aR = -1.3 + Math.sin(age * 12) * 0.25; }
    if (act === 'punch') { const k = (age * 2.2) % 1; aR = -2.4 + (k < 0.3 ? k / 0.3 : 1 - (k - 0.3) / 0.7) * 2.2; bow = 0.15; }
    if (act === 'laugh') { bow = -0.15 + Math.abs(Math.sin(age * 18)) * 0.12; aL = -0.4; aR = -0.4; aLz = 0.5; aRz = -0.5; }
    if (act === 'think') { aR = -2.0; aRz = 0.9; }
    if (act === 'angry') { aL = -0.2; aR = -0.2; aLz = 0.6; aRz = -0.6; bow = Math.sin(age * 30) * 0.05; }
    const lerp = (o: THREE.Object3D | null, axis: 'x' | 'z', v: number) => { if (o) o.rotation[axis] += (v - o.rotation[axis]) * 0.25; };
    lerp(legL.current, 'x', Math.sin(t) * 0.6 * w);
    lerp(legR.current, 'x', -Math.sin(t) * 0.6 * w);
    lerp(armL.current, 'x', aL); lerp(armL.current, 'z', aLz);
    lerp(armR.current, 'x', aR); lerp(armR.current, 'z', aRz);
    lerp(torso.current, 'x', bow);
    if (body.current) body.current.position.y = Math.abs(Math.sin(t)) * 0.035 * w;
  });
  const coat = new THREE.Color(color).lerp(new THREE.Color('#1c1d22'), 0.35).getStyle();
  return (
    <group scale={0.72}>
      {onSea && (
        <group>
          <mesh position={[0, 0.05, 0]} scale={[0.55, 0.3, 1.15]} castShadow>
            <cylinderGeometry args={[0.5, 0.32, 0.4, 7]} />
            <meshStandardMaterial color="#7a5232" flatShading />
          </mesh>
          <mesh position={[0.38, 0.25, 0]} rotation-z={-0.5}><boxGeometry args={[0.04, 0.6, 0.04]} /><meshStandardMaterial color="#5b3a22" /></mesh>
        </group>
      )}
      <group ref={body}>
        <group ref={legL} position={[-0.09, 0.46, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow><boxGeometry args={[0.11, 0.42, 0.12]} /><meshStandardMaterial color="#25272d" flatShading /></mesh>
          <mesh position={[0, -0.42, 0.04]}><boxGeometry args={[0.12, 0.05, 0.2]} /><meshStandardMaterial color="#111" flatShading /></mesh>
        </group>
        <group ref={legR} position={[0.09, 0.46, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow><boxGeometry args={[0.11, 0.42, 0.12]} /><meshStandardMaterial color="#25272d" flatShading /></mesh>
          <mesh position={[0, -0.42, 0.04]}><boxGeometry args={[0.12, 0.05, 0.2]} /><meshStandardMaterial color="#111" flatShading /></mesh>
        </group>
        <group ref={torso} position={[0, 0.46, 0]}>
          {/* redingote */}
          <mesh position={[0, 0.24, 0]} castShadow><cylinderGeometry args={[0.16, 0.22, 0.5, 7]} /><meshStandardMaterial color={coat} flatShading /></mesh>
          <mesh position={[0, 0.0, -0.05]} castShadow><cylinderGeometry args={[0.22, 0.25, 0.14, 7, 1, true, Math.PI * 0.6, Math.PI * 0.8]} /><meshStandardMaterial color={coat} flatShading side={THREE.DoubleSide} /></mesh>
          <mesh position={[0, 0.34, 0.135]}><boxGeometry args={[0.1, 0.2, 0.04]} /><meshStandardMaterial color="#f5f1e6" flatShading /></mesh>
          <mesh position={[0, 0.4, 0.16]}><boxGeometry args={[0.08, 0.04, 0.02]} /><meshStandardMaterial color={color} flatShading /></mesh>
          {/* écharpe diplomatique */}
          <mesh position={[0, 0.22, 0.02]} rotation-z={0.6}><boxGeometry args={[0.06, 0.55, 0.42]} /><meshStandardMaterial color={color} flatShading /></mesh>
          {/* bras */}
          <group ref={armL} position={[-0.2, 0.44, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow><boxGeometry args={[0.09, 0.36, 0.1]} /><meshStandardMaterial color={coat} flatShading /></mesh>
            <mesh position={[0, -0.38, 0]}><icosahedronGeometry args={[0.05, 0]} /><meshStandardMaterial color="#f0d2b0" flatShading /></mesh>
          </group>
          <group ref={armR} position={[0.2, 0.44, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow><boxGeometry args={[0.09, 0.36, 0.1]} /><meshStandardMaterial color={coat} flatShading /></mesh>
            <mesh position={[0, -0.38, 0]}><icosahedronGeometry args={[0.05, 0]} /><meshStandardMaterial color="#f0d2b0" flatShading /></mesh>
            <mesh position={[0.02, -0.45, 0.02]} castShadow><boxGeometry args={[0.07, 0.17, 0.24]} /><meshStandardMaterial color="#5b3a22" flatShading /></mesh>
          </group>
          {/* tête */}
          <mesh position={[0, 0.62, 0]} castShadow><icosahedronGeometry args={[0.16, 1]} /><meshStandardMaterial color="#f0d2b0" flatShading /></mesh>
          <mesh position={[0, 0.57, 0.15]}><boxGeometry args={[0.14, 0.03, 0.03]} /><meshStandardMaterial color="#3b2a1d" flatShading /></mesh>
          <mesh position={[-0.05, 0.65, 0.145]}><boxGeometry args={[0.025, 0.025, 0.01]} /><meshStandardMaterial color="#111" /></mesh>
          <mesh position={[0.05, 0.65, 0.145]}><boxGeometry args={[0.025, 0.025, 0.01]} /><meshStandardMaterial color="#111" /></mesh>
          {/* haut-de-forme */}
          <mesh position={[0, 0.76, 0]} castShadow><cylinderGeometry args={[0.21, 0.21, 0.03, 10]} /><meshStandardMaterial color="#15161a" flatShading /></mesh>
          <mesh position={[0, 0.9, 0]} castShadow><cylinderGeometry args={[0.13, 0.14, 0.26, 10]} /><meshStandardMaterial color="#15161a" flatShading /></mesh>
          <mesh position={[0, 0.81, 0]}><cylinderGeometry args={[0.142, 0.142, 0.05, 10]} /><meshStandardMaterial color={color} flatShading /></mesh>
        </group>
      </group>
    </group>
  );
}

const EMOTE_ICON = Object.fromEntries(EMOTES.map((e) => [e.kind, e.icon]));

/** Un diplomate (le sien ou celui d'un autre), interpolé vers sa position. */
/** Taille du diplomate sur la carte (dans un palais : 1). */
export const MAP_AVATAR_SCALE = 0.18;

export function DiplomatAvatar({ a, isMe, inPalace }: { a: Avatar; isMe: boolean; inPalace?: boolean }) {
  const g = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const plane = useRef<THREE.Group>(null);
  const prop = useRef<THREE.Mesh>(null);
  const walking = useRef(0);
  const last = useRef(new THREE.Vector3(a.x, 0, a.z));
  const lift = useRef(0);
  const emoteRef = useRef<THREE.Group>(null);
  const color = POWER_INFO[a.power].color;
  useLayoutEffect(() => {
    // position initiale posée une seule fois : ensuite seule l'animation la modifie (pas de retour au niveau 0)
    g.current?.position.set(a.x, inPalace ? 0 : groundAt(a.x, a.z), a.z);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFrame((_, dt) => {
    if (!g.current) return;
    // vol de retour après expulsion : t ∈ [0, 1], ou null
    let flyT: number | null = null;
    let tx = isMe ? local.x : a.x, tz = isMe ? local.z : a.z;
    if (isMe && local.flight) flyT = Math.min(1, (performance.now() - local.flight.start) / FLIGHT_MS);
    else if (!isMe && a.flight) {
      const t = (Date.now() - a.flight.at) / FLIGHT_MS;
      if (t >= 0 && t < 1) {
        flyT = t;
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        tx = a.flight.fx + (a.x - a.flight.fx) * e; tz = a.flight.fz + (a.z - a.flight.fz) * e;
      }
    }
    const rot = isMe ? local.rot : flyT !== null && a.flight ? Math.atan2(a.x - a.flight.fx, a.z - a.flight.fz) : a.rot;
    const p = g.current.position;
    if (!isMe && flyT === null) { p.x += (tx - p.x) * Math.min(1, dt * 10); p.z += (tz - p.z) * Math.min(1, dt * 10); }
    else { p.x = tx; p.z = tz; }
    const ground = inPalace ? 0 : groundAt(p.x, p.z);
    p.y = ground > p.y ? ground : p.y + (ground - p.y) * Math.min(1, dt * 10);
    // saut : le sien en direct, celui des autres lissé
    const jump = isMe ? local.y : (a.y ?? 0);
    lift.current = isMe ? jump : lift.current + (jump - lift.current) * Math.min(1, dt * 14);
    if (body.current) {
      body.current.position.y = flyT !== null ? 0 : lift.current;
      body.current.visible = flyT === null;
    }
    if (plane.current) {
      plane.current.visible = flyT !== null;
      if (flyT !== null) {
        plane.current.position.y = 0.6 + Math.sin(Math.PI * flyT) * 2.4;
        plane.current.rotation.x = -Math.cos(Math.PI * flyT) * 0.35;
        plane.current.rotation.z = Math.sin(flyT * 9) * 0.08;
      }
      if (prop.current) prop.current.rotation.z += dt * 40;
    }
    let dr = rot - g.current.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2;
    while (dr < -Math.PI) dr += Math.PI * 2;
    g.current.rotation.y += dr * Math.min(1, dt * 10);
    const moved = Math.hypot(p.x - last.current.x, p.z - last.current.z) / Math.max(dt, 0.001);
    walking.current += ((moved > 0.2 && lift.current < 0.05 ? 1 : 0) - walking.current) * Math.min(1, dt * 8);
    last.current.set(p.x, 0, p.z);
    if (emoteRef.current) {
      const age = a.emote ? (Date.now() - a.emote.at) / 1000 : 99;
      emoteRef.current.visible = age < 3;
      emoteRef.current.position.y = 1.15 + lift.current + Math.min(age, 0.4) * 0.5 + Math.sin(age * 6) * 0.03;
    }
  });
  const onSea = !inPalace && groundAt(isMe ? local.x : a.x, isMe ? local.z : a.z) < LAND_H * 0.5;
  return (
    // sur la carte, le diplomate est tout petit : on a l'impression de traverser le continent
    <group ref={g} scale={inPalace ? 1 : MAP_AVATAR_SCALE}>
      <group ref={body}>
        <DiplomatModel color={color} walking={walking} onSea={onSea} emote={a.emote} />
        <Label text={`${a.mic ? (a.speaking ? '🔊 ' : '🎙 ') : ''}${a.name}`} y={inPalace ? 0.98 : 1.02} height={inPalace ? 0.2 : 0.26} bg={isMe ? 'rgba(224,180,60,0.92)' : 'rgba(20,24,32,0.78)'} fg={isMe ? '#1d1608' : '#fff'} />
      </group>
      <group ref={plane} visible={false}>
        <Biplane color={color} propRef={prop} />
        <Label text={`✈️ ${a.name}`} y={0.55} height={0.2} bg="rgba(20,24,32,0.78)" fg="#fff" />
      </group>
      <group ref={emoteRef} visible={false}>
        {a.emote && <Label text={EMOTE_ICON[a.emote.kind]} y={0} height={0.42} bg="rgba(255,255,255,0.95)" fg="#000" />}
      </group>
      {isMe && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.28, 0.34, 20]} />
          <meshBasicMaterial color="#ffe17a" transparent opacity={0.8} />
        </mesh>
      )}
    </group>
  );
}

/** Petit biplan d'époque qui ramène un diplomate expulsé (nez vers +z). */
function Biplane({ color, propRef }: { color: string; propRef: React.RefObject<THREE.Mesh> }) {
  const canvas = '#efe3c2';
  return (
    <group scale={0.9}>
      <mesh castShadow rotation-x={Math.PI / 2}><cylinderGeometry args={[0.07, 0.045, 0.75, 8]} /><meshStandardMaterial color={color} flatShading /></mesh>
      <mesh position={[0, 0.06, 0.05]} castShadow><boxGeometry args={[0.95, 0.018, 0.2]} /><meshStandardMaterial color={canvas} flatShading /></mesh>
      <mesh position={[0, -0.07, 0.07]} castShadow><boxGeometry args={[0.85, 0.018, 0.18]} /><meshStandardMaterial color={canvas} flatShading /></mesh>
      {[-0.32, 0.32].map((x) => (
        <mesh key={x} position={[x, 0, 0.06]}><boxGeometry args={[0.012, 0.13, 0.012]} /><meshStandardMaterial color="#5b4630" /></mesh>
      ))}
      <mesh position={[0, 0.02, -0.33]}><boxGeometry args={[0.32, 0.015, 0.1]} /><meshStandardMaterial color={canvas} flatShading /></mesh>
      <mesh position={[0, 0.08, -0.34]}><boxGeometry args={[0.015, 0.14, 0.09]} /><meshStandardMaterial color={color} flatShading /></mesh>
      <mesh position={[0, 0.1, -0.02]}><sphereGeometry args={[0.045, 8, 6]} /><meshStandardMaterial color="#2b2622" /></mesh>
      <mesh position={[0, 0, 0.39]}><coneGeometry args={[0.04, 0.06, 8]} /><meshStandardMaterial color="#888" /></mesh>
      <mesh ref={propRef} position={[0, 0, 0.42]}><boxGeometry args={[0.32, 0.03, 0.01]} /><meshStandardMaterial color="#4a3826" /></mesh>
    </group>
  );
}

// ---------- palais sur la carte ----------
/** Sol sous le palais : le plus haut point de son emprise, pour qu'aucune pente ne le traverse. */
function palaceGround(x: number, z: number): number {
  let top = groundAt(x, z);
  for (const [dx, dz] of [[-0.29, -0.17], [0.29, -0.17], [-0.29, 0.27], [0.29, 0.27]]) top = Math.max(top, groundAt(x + dx, z + dz));
  return top;
}
export function PalaceBuilding({ power, count, closed, onClick }: { power: Power; count: number; closed: boolean; onClick?: () => void }) {
  const [x, z] = PALACE_XZ[power];
  const color = POWER_INFO[power].color;
  const fountain = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (fountain.current) fountain.current.scale.y = 1 + Math.sin(clock.elapsedTime * 6) * 0.15; });
  const stone = '#efe6d2', trim = '#d6c9a8';
  return (
    <group position={[x, palaceGround(x, z), z]} rotation-y={0} scale={0.34} onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      {/* parvis (socle qui descend dans le relief) et jardins */}
      <mesh position={[0, -0.13, 0.15]} receiveShadow castShadow><boxGeometry args={[1.7, 0.34, 1.3]} /><meshStandardMaterial color="#cfc6ae" flatShading /></mesh>
      {[-0.65, 0.65].map((hx) => (
        <mesh key={hx} position={[hx, 0.07, 0.62]} castShadow><boxGeometry args={[0.3, 0.08, 0.16]} /><meshStandardMaterial color="#3f7d45" flatShading /></mesh>
      ))}
      <mesh position={[0, 0.06, 0.62]}><cylinderGeometry args={[0.16, 0.18, 0.06, 10]} /><meshStandardMaterial color={trim} flatShading /></mesh>
      <mesh position={[0, 0.093, 0.62]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.13, 10]} /><meshStandardMaterial color="#5aa3d6" roughness={0.3} polygonOffset polygonOffsetFactor={-1} /></mesh>
      <mesh ref={fountain} position={[0, 0.14, 0.62]}><coneGeometry args={[0.03, 0.14, 5]} /><meshStandardMaterial color="#cfe9fb" transparent opacity={0.8} /></mesh>
      {/* ailes */}
      {[-0.52, 0.52].map((wx) => (
        <group key={wx} position={[wx, 0, -0.12]}>
          <mesh position={[0, 0.2, 0]} castShadow><boxGeometry args={[0.5, 0.36, 0.5]} /><meshStandardMaterial color={stone} flatShading /></mesh>
          <mesh position={[0, 0.41, 0]} castShadow><boxGeometry args={[0.54, 0.06, 0.54]} /><meshStandardMaterial color={trim} flatShading /></mesh>
          <mesh position={[0, 0.5, 0]} castShadow rotation-y={Math.PI / 4}><coneGeometry args={[0.36, 0.14, 4]} /><meshStandardMaterial color={color} flatShading /></mesh>
          {[-0.14, 0, 0.14].map((wx2) => (
            <mesh key={wx2} position={[wx2, 0.22, 0.252]}><boxGeometry args={[0.07, 0.13, 0.01]} /><meshStandardMaterial color="#3b5670" emissive="#ffcf7a" emissiveIntensity={0.25} /></mesh>
          ))}
        </group>
      ))}
      {/* corps central + portique */}
      <mesh position={[0, 0.26, -0.12]} castShadow><boxGeometry args={[0.6, 0.48, 0.56]} /><meshStandardMaterial color={stone} flatShading /></mesh>
      <mesh position={[0, 0.06, 0.24]} castShadow><boxGeometry args={[0.6, 0.06, 0.2]} /><meshStandardMaterial color={trim} flatShading /></mesh>
      <mesh position={[0, 0.03, 0.36]}><boxGeometry args={[0.44, 0.03, 0.08]} /><meshStandardMaterial color={trim} flatShading /></mesh>
      {[-0.22, -0.075, 0.075, 0.22].map((cx) => (
        <mesh key={cx} position={[cx, 0.27, 0.27]} castShadow><cylinderGeometry args={[0.025, 0.03, 0.38, 6]} /><meshStandardMaterial color="#fbf6ea" flatShading /></mesh>
      ))}
      <mesh position={[0, 0.5, 0.25]} rotation-x={0} castShadow><boxGeometry args={[0.62, 0.06, 0.2]} /><meshStandardMaterial color={trim} flatShading /></mesh>
      <mesh position={[0, 0.57, 0.25]} rotation-z={Math.PI / 2} rotation-y={Math.PI / 2} scale={[1, 1, 1]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.62, 3]} /><meshStandardMaterial color={stone} flatShading />
      </mesh>
      <mesh position={[0, 0.16, 0.17]}><boxGeometry args={[0.13, 0.22, 0.02]} /><meshStandardMaterial color="#5b3a22" /></mesh>
      {/* dôme */}
      <mesh position={[0, 0.56, -0.12]} castShadow><cylinderGeometry args={[0.2, 0.22, 0.14, 10]} /><meshStandardMaterial color={trim} flatShading /></mesh>
      <mesh position={[0, 0.63, -0.12]} castShadow><sphereGeometry args={[0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color={color} flatShading metalness={0.2} /></mesh>
      <mesh position={[0, 0.88, -0.12]}><coneGeometry args={[0.03, 0.1, 5]} /><meshStandardMaterial color="#e0b43c" /></mesh>
      {/* mât et drapeau */}
      <mesh position={[0, 1.08, -0.12]}><cylinderGeometry args={[0.01, 0.012, 0.4, 4]} /><meshStandardMaterial color="#444" /></mesh>
      <group position={[0, 1.24, -0.12]}><ClothFlag color={color} width={0.3} height={0.18} /></group>
      <Label text={`${closed ? '🔒 ' : ''}Palais · ${POWER_INFO[power].name}${count ? `  👥 ${count}` : ''}`} y={1.55} height={0.2} bg="rgba(250,244,230,0.92)" fg="#2b2418" />
    </group>
  );
}

// ---------- pigeons ----------
export function Pigeons({ pigeons }: { pigeons: Pigeon[] }) {
  const flying = pigeons.filter((p) => !p.delivered);
  return <group>{flying.map((p) => <PigeonBird key={p.id} p={p} />)}</group>;
}

function PigeonBird({ p }: { p: Pigeon }) {
  const g = useRef<THREE.Group>(null);
  const wl = useRef<THREE.Mesh>(null), wr = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const t = Math.min(1, Math.max(0, (Date.now() - p.sentAt) / (p.arrivesAt - p.sentAt)));
    const [a, b] = p.path;
    g.current.position.set(a[0] + (b[0] - a[0]) * t, 2.2 + Math.sin(t * Math.PI) * 1.5, a[1] + (b[1] - a[1]) * t);
    g.current.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
    g.current.visible = t < 1;
    const f = Math.sin(clock.elapsedTime * 14) * 0.7;
    if (wl.current) wl.current.rotation.z = f;
    if (wr.current) wr.current.rotation.z = -f;
  });
  return (
    <group ref={g}>
      <mesh><icosahedronGeometry args={[0.12, 0]} /><meshStandardMaterial color="#e9e9f0" flatShading /></mesh>
      <mesh position={[0, 0.05, 0.12]}><icosahedronGeometry args={[0.07, 0]} /><meshStandardMaterial color="#c9cbd8" flatShading /></mesh>
      <mesh ref={wl} position={[-0.05, 0.03, 0]}><boxGeometry args={[0.3, 0.015, 0.12]} /><meshStandardMaterial color="#d7d8e2" /></mesh>
      <mesh ref={wr} position={[0.05, 0.03, 0]}><boxGeometry args={[0.3, 0.015, 0.12]} /><meshStandardMaterial color="#d7d8e2" /></mesh>
      <mesh position={[0, 0.02, -0.1]}><boxGeometry args={[0.06, 0.06, 0.06]} /><meshStandardMaterial color="#f2ead8" /></mesh>
    </group>
  );
}

// ---------- espaces fermés : un voile coloré au-dessus des territoires ----------
export function ClosedZones({ state, closed }: { state: GameState; closed: Partial<Record<Power, boolean>> }) {
  const geos = useMemo(() => {
    const out: { power: Power; geo: THREE.ExtrudeGeometry }[] = [];
    for (const power of POWERS) {
      if (!closed[power]) continue;
      const polys = PROVINCES.filter((p) => zoneOwner(state, p.id) === power).flatMap((p) => MAP.provinces[p.id].polys);
      if (!polys.length) continue;
      const shapes = polys.map((rings) => {
        const s = new THREE.Shape(rings[0].map(([x, y]) => new THREE.Vector2(x, y)));
        for (const h of rings.slice(1)) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
        return s;
      });
      const geo = new THREE.ExtrudeGeometry(shapes, { depth: 1.1, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, LAND_H, 0);
      out.push({ power, geo });
    }
    return out;
  }, [state, closed]);
  useEffect(() => () => geos.forEach((g) => g.geo.dispose()), [geos]);
  return (
    <group>
      {geos.map(({ power, geo }) => (
        <mesh key={power} geometry={geo} raycast={() => null}>
          <meshStandardMaterial color={POWER_INFO[power].color} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

// ---------- contrôle du diplomate local ----------
const keys = new Set<string>();
if (typeof window !== 'undefined') {
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    const k = e.key === ' ' ? 'space' : e.key.toLowerCase();
    if (k === 'space' && local.ready) e.preventDefault(); // pas de clic involontaire sur un bouton
    keys.add(k);
  });
  addEventListener('keyup', (e) => keys.delete(e.key === ' ' ? 'space' : e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
}

const GRAVITY = 14;
const JUMP_V = 4.6;

/** Déplace le diplomate au clavier (ZQSD/WASD/flèches, Maj pour courir, Espace pour sauter),
 *  s'arrête net devant un espace fermé, suit avec la caméra et envoie la position. */
export function LocalDiplomatController({ active, bounds }: { active: boolean; bounds?: { w: number; d: number } }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: { target: THREE.Vector3; update: () => void } | null };
  const lastSent = useRef(0);
  const sentPos = useRef({ x: NaN, z: NaN, rot: NaN, y: NaN });
  const init = useRef(false);

  useFrame((_, rawDt) => {
    if (!active || !local.ready) { init.current = false; return; }
    const dt = Math.min(rawDt, 0.05);
    const fl = local.flight;
    if (fl) {
      // vol de retour : pas de contrôle, la caméra suit l'avion
      const t = Math.min(1, (performance.now() - fl.start) / FLIGHT_MS);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      local.x = fl.fx + (fl.tx - fl.fx) * e; local.z = fl.fz + (fl.tz - fl.fz) * e;
      local.rot = Math.atan2(fl.tx - fl.fx, fl.tz - fl.fz);
      if (t >= 1) { local.flight = null; local.x = fl.tx; local.z = fl.tz; }
    } else {
      const speed = (bounds ? (keys.has('shift') ? 4.2 : 2.4) : (keys.has('shift') ? 1.5 : 0.75)) * dt;
      // direction relative à la caméra
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const mv = new THREE.Vector3();
      if (keys.has('z') || keys.has('w') || keys.has('arrowup')) mv.add(fwd);
      if (keys.has('s') || keys.has('arrowdown')) mv.sub(fwd);
      if (keys.has('d') || keys.has('arrowright')) mv.add(right);
      if (keys.has('q') || keys.has('a') || keys.has('arrowleft')) mv.sub(right);
      if (mv.lengthSq() > 0) {
        mv.normalize().multiplyScalar(speed);
        local.rot = Math.atan2(mv.x, mv.z);
        let nx = local.x + mv.x, nz = local.z + mv.z;
        if (bounds) {
          nx = Math.max(-bounds.w / 2 + 0.4, Math.min(bounds.w / 2 - 0.4, nx));
          nz = Math.max(-bounds.d / 2 + 0.4, Math.min(bounds.d / 2 + 0.6, nz));
          local.x = nx; local.z = nz;
        } else if (local.canEnter(nx, nz)) {
          local.x = nx; local.z = nz;
        } else {
          // on glisse le long de la frontière fermée, sinon on reste planté devant
          if (local.canEnter(nx, local.z)) local.x = nx;
          else if (local.canEnter(local.x, nz)) local.z = nz;
          local.onBlocked(nx, nz);
        }
      }
      // saut
      const onGround = local.y <= 0.0001;
      if (keys.has('space') && onGround) local.vy = JUMP_V;
      if (!onGround || local.vy > 0) {
        local.vy -= GRAVITY * dt;
        local.y = Math.max(0, local.y + local.vy * dt);
        if (local.y === 0) local.vy = 0;
      }
    }
    const now = performance.now();
    const s = sentPos.current;
    const y = Math.round(local.y * 20) / 20;
    if (!fl && now - lastSent.current > 90 && (s.x !== local.x || s.z !== local.z || s.rot !== local.rot || s.y !== y)) {
      lastSent.current = now;
      sentPos.current = { x: local.x, z: local.z, rot: local.rot, y };
      socket.emit('avatar:move', { x: local.x, z: local.z, rot: local.rot, y });
    }
    // caméra : la cible suit le diplomate, la caméra garde son décalage
    if (controls) {
      const gy = bounds ? 0.6 : groundAt(local.x, local.z) + 0.1 + (fl ? 1.2 : 0);
      const target = new THREE.Vector3(local.x, gy, local.z);
      if (!init.current) {
        init.current = true;
        const offset = bounds ? new THREE.Vector3(0, 6, 8) : new THREE.Vector3(0, 0.8, 1.1);
        camera.position.copy(target).add(offset);
        controls.target.copy(target);
      } else {
        const nt = controls.target.clone().lerp(target, Math.min(1, dt * 8));
        camera.position.add(nt.clone().sub(controls.target));
        controls.target.copy(nt);
      }
      controls.update();
    }
  });
  return null;
}
