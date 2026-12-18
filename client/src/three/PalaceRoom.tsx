// Intérieur d'un palais des congrès, décorable par son propriétaire.
import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { PALACE_SIZE, POWER_INFO, type Avatar, type PalaceConfig, type PalaceItem, type Power } from '@diplo/shared';
import { DiplomatAvatar } from './Diplomats';
import { local } from '../localDiplomat';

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

export function PalaceRoom({ owner, config, avatars, mySid, editing, placing, onPlace, onRemove, onExit }: {
  owner: Power; config: PalaceConfig; avatars: Avatar[]; mySid?: string; editing: boolean; placing: PalaceItem['kind'] | null;
  onPlace: (x: number, z: number) => void; onRemove: (index: number) => void; onExit: () => void;
}) {
  const tex = useMemo(() => floorTexture(config.floor), [config.floor]);
  const color = POWER_INFO[owner].color;
  const onFloor = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (editing && placing) onPlace(e.point.x, e.point.z);
    else local.target = { x: e.point.x, z: e.point.z };
  };
  return (
    <group>
      <color attach="background" args={['#14110e']} />
      <ambientLight intensity={0.55} color="#ffe8c8" />
      <directionalLight position={[3, 8, 6]} intensity={0.9} castShadow />
      <mesh rotation-x={-Math.PI / 2} receiveShadow onClick={onFloor} userData={{ floor: true }}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={tex} roughness={config.floor === 'marbre' ? 0.25 : 0.8} />
      </mesh>
      {/* murs */}
      <mesh position={[0, H / 2, -D / 2]} receiveShadow><boxGeometry args={[W, H, 0.2]} /><meshStandardMaterial color={config.wall} /></mesh>
      <mesh position={[-W / 2, H / 2, 0]} receiveShadow><boxGeometry args={[0.2, H, D]} /><meshStandardMaterial color={config.wall} /></mesh>
      <mesh position={[W / 2, H / 2, 0]} receiveShadow><boxGeometry args={[0.2, H, D]} /><meshStandardMaterial color={config.wall} /></mesh>
      {/* boiseries et corniche */}
      <mesh position={[0, 0.5, -D / 2 + 0.12]}><boxGeometry args={[W, 1, 0.05]} /><meshStandardMaterial color="#4d2f1b" /></mesh>
      <mesh position={[0, H - 0.1, -D / 2 + 0.12]}><boxGeometry args={[W, 0.2, 0.08]} /><meshStandardMaterial color="#c9a15b" /></mesh>
      {[-4, 4].map((x) => (
        <group key={x} position={[x, 2.1, -D / 2 + 0.12]}>
          <mesh><boxGeometry args={[1.6, 1.8, 0.04]} /><meshStandardMaterial color="#cfe3f2" emissive="#9cc8e8" emissiveIntensity={0.35} /></mesh>
          <mesh position={[0, 0, 0.03]}><boxGeometry args={[0.06, 1.8, 0.02]} /><meshStandardMaterial color="#c9a15b" /></mesh>
        </group>
      ))}
      {/* porte de sortie */}
      <group position={[0, 0, D / 2 - 0.1]} onClick={(e) => { e.stopPropagation(); onExit(); }}>
        <mesh position={[0, 0.02, 0]}><boxGeometry args={[1.6, 0.03, 0.8]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} /></mesh>
      </group>
      {config.items.map((it, i) => (
        <group key={i} position={[it.x, 0, it.z]} rotation-y={it.rot}
          onClick={(e) => { if (editing && !placing) { e.stopPropagation(); onRemove(i); } else if (editing && placing) { e.stopPropagation(); onPlace(e.point.x, e.point.z); } }}>
          <PalaceItemModel item={it} color={color} />
        </group>
      ))}
      {avatars.map((a) => <DiplomatAvatar key={a.sid} a={a} isMe={a.sid === mySid} inPalace />)}
    </group>
  );
}
