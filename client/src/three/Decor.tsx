// Décors iconiques low poly posés sur la carte (tour Eiffel, Big Ben, Kremlin…), montagnes et forêts.
import { useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ARMY_ADJ, CAPITAL, PALACE_XZ, POWERS, PROV, PROVINCES, geoXZ, isNeutralLand, layoutOf, provinceAt, reliefAt, surfaceAt, type Season } from '@diplo/shared';
import { Puffs } from './UnitModels';
import { ReliefK } from './terrain';

const KX = Math.cos((50 * Math.PI) / 180);
export const geoPos = (lon: number, lat: number, h?: number): [number, number, number] => {
  const x = (lon - 12) * KX, z = -(lat - 50);
  return [x, h ?? surfaceAt(x, z), z];
};

const M = ({ c, rough = 0.9 }: { c: string; rough?: number }) => <meshStandardMaterial color={c} flatShading roughness={rough} />;

function At({ lon, lat, s = 1, ry = 0, children }: { lon: number; lat: number; s?: number; ry?: number; children: ReactNode }) {
  return <group position={geoPos(lon, lat)} scale={s} rotation-y={ry}>{children}</group>;
}

/** Profil courbe d'un tronçon de tour à section carrée (lathe à 4 côtés). */
function towerLathe(y0: number, y1: number, r0: number, r1: number, curve = 1.6) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(r1 + (r0 - r1) * (1 - t) ** curve, y0 + (y1 - y0) * t));
  }
  return new THREE.LatheGeometry(pts, 4, Math.PI / 4).toNonIndexed();
}
const EIFFEL = {
  mid: towerLathe(0.34, 0.66, 0.15, 0.065),
  top: towerLathe(0.68, 1.18, 0.07, 0.012, 2.2),
};
function Eiffel() {
  const c = '#7b5a3a', d = '#5e4329';
  // quatre pieds courbes qui se rejoignent au premier étage, avec les grandes arches
  const legs = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  return (
    <group>
      {legs.map(([sx, sz], i) => (
        <group key={i}>
          <mesh position={[sx * 0.2, 0.08, sz * 0.2]} rotation={[-sz * 0.42, 0, sx * 0.42]} castShadow>
            <boxGeometry args={[0.09, 0.2, 0.09]} /><M c={c} />
          </mesh>
          <mesh position={[sx * 0.15, 0.24, sz * 0.15]} rotation={[-sz * 0.3, 0, sx * 0.3]} castShadow>
            <boxGeometry args={[0.075, 0.16, 0.075]} /><M c={c} />
          </mesh>
        </group>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <group key={`a${i}`} rotation-y={(i * Math.PI) / 2}>
          <mesh position={[0, 0.06, 0.2]}><torusGeometry args={[0.15, 0.016, 4, 12, Math.PI]} /><M c={d} /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.33, 0]} castShadow><boxGeometry args={[0.36, 0.035, 0.36]} /><M c={d} /></mesh>
      <mesh geometry={EIFFEL.mid} castShadow><M c={c} /></mesh>
      <mesh position={[0, 0.67, 0]} castShadow><boxGeometry args={[0.17, 0.025, 0.17]} /><M c={d} /></mesh>
      <mesh geometry={EIFFEL.top} castShadow><M c={c} /></mesh>
      <mesh position={[0, 1.2, 0]}><boxGeometry args={[0.035, 0.04, 0.035]} /><M c={d} /></mesh>
      <mesh position={[0, 1.28, 0]}><cylinderGeometry args={[0.004, 0.006, 0.14, 4]} /><M c={d} /></mesh>
    </group>
  );
}
function BigBen() {
  return (
    <group>
      <mesh position={[0, 0.3, 0]} castShadow><boxGeometry args={[0.13, 0.6, 0.13]} /><M c="#c9a76a" /></mesh>
      <mesh position={[0, 0.66, 0]} castShadow><boxGeometry args={[0.16, 0.12, 0.16]} /><M c="#b8955a" /></mesh>
      <mesh position={[0, 0.66, 0.082]}><circleGeometry args={[0.045, 8]} /><meshBasicMaterial color="#fff8e0" /></mesh>
      <mesh position={[0, 0.82, 0]} castShadow><coneGeometry args={[0.11, 0.22, 4]} /><M c="#3d4a3a" /></mesh>
    </group>
  );
}

function Kremlin() {
  return (
    <group>
      <mesh position={[0, 0.12, 0]} castShadow><boxGeometry args={[0.36, 0.24, 0.24]} /><M c="#b5402f" /></mesh>
      {[-0.11, 0.11].map((x) => (
        <group key={x} position={[x, 0.24, 0]}>
          <mesh position={[0, 0.1, 0]} castShadow><cylinderGeometry args={[0.05, 0.05, 0.2, 6]} /><M c="#f1e6d0" /></mesh>
          <mesh position={[0, 0.26, 0]} scale={[1, 1.3, 1]} castShadow><sphereGeometry args={[0.08, 6, 4]} /><M c={x < 0 ? '#2f8a57' : '#e0b43c'} /></mesh>
          <mesh position={[0, 0.38, 0]}><coneGeometry args={[0.03, 0.1, 5]} /><M c="#e0b43c" /></mesh>
        </group>
      ))}
    </group>
  );
}

function BrandenburgGate() {
  return (
    <group>
      {[-0.15, -0.05, 0.05, 0.15].map((x) => (
        <mesh key={x} position={[x, 0.15, 0]} castShadow><boxGeometry args={[0.04, 0.3, 0.06]} /><M c="#e5dcc4" /></mesh>
      ))}
      <mesh position={[0, 0.33, 0]} castShadow><boxGeometry args={[0.4, 0.07, 0.1]} /><M c="#d8cdb0" /></mesh>
      <mesh position={[0, 0.41, 0]} castShadow><boxGeometry args={[0.12, 0.08, 0.06]} /><M c="#4f6f5c" /></mesh>
    </group>
  );
}

/** Colisée : trois rangées d'arcades sur une ellipse, l'attique, et un pan effondré côté nord. */
function Colosseum() {
  const N = 26, A = 0.34, B = 0.27;
  const stone = '#d8bf93', shade = '#b89c6c';
  const pillars: JSX.Element[] = [];
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const x = Math.cos(t) * A, z = Math.sin(t) * B;
    const ruined = Math.sin(t) < -0.55; // pan effondré
    const tiers = ruined ? 2 : 3;
    const yaw = -Math.atan2(z / (B * B), x / (A * A));
    for (let k = 0; k < tiers; k++) {
      pillars.push(
        <mesh key={`${i}-${k}`} position={[x, 0.05 + k * 0.1, z]} rotation-y={yaw} castShadow>
          <boxGeometry args={[0.03, 0.09, 0.045]} /><M c={stone} />
        </mesh>,
      );
    }
    if (!ruined) pillars.push(<mesh key={`att${i}`} position={[x, 0.33, z]} rotation-y={yaw}><boxGeometry args={[0.03, 0.06, 0.085]} /><M c={stone} /></mesh>);
  }
  const ring = (y: number, h: number, sc = 1, open = false) => (
    <mesh position={[0, y, 0]} scale={[A * sc, 1, B * sc]}>
      <cylinderGeometry args={[1, 1, h, 40, 1, true, open ? -0.35 : 0, open ? Math.PI * 2 - 1.5 : Math.PI * 2]} />
      <meshStandardMaterial color={shade} flatShading side={THREE.DoubleSide} />
    </mesh>
  );
  return (
    <group>
      {pillars}
      {ring(0.1, 0.012)}{ring(0.2, 0.012)}
      {ring(0.3, 0.014, 1, true)}
      {/* gradins intérieurs */}
      <mesh position={[0, 0.07, 0]} scale={[A * 0.82, 1, B * 0.82]}>
        <cylinderGeometry args={[1, 0.7, 0.14, 32, 1, true]} />
        <meshStandardMaterial color="#c8ad7c" flatShading side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.012, 0]} rotation-x={-Math.PI / 2} scale={[A * 0.58, B * 0.58, 1]}><circleGeometry args={[1, 24]} /><M c="#e2cfa3" /></mesh>
    </group>
  );
}
function HagiaSophia() {
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow><boxGeometry args={[0.32, 0.2, 0.32]} /><M c="#d99a7a" /></mesh>
      <mesh position={[0, 0.2, 0]} castShadow><sphereGeometry args={[0.15, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2]} /><M c="#9db1b8" /></mesh>
      {[[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, 0.25, 0]} castShadow><cylinderGeometry args={[0.02, 0.025, 0.5, 6]} /><M c="#efe6d6" /></mesh>
          <mesh position={[0, 0.53, 0]}><coneGeometry args={[0.03, 0.08, 6]} /><M c="#7b8d94" /></mesh>
        </group>
      ))}
    </group>
  );
}

function Riesenrad() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.z += dt * 0.3; });
  return (
    <group>
      <mesh position={[0, 0.15, 0]} castShadow><boxGeometry args={[0.05, 0.3, 0.12]} /><M c="#7a2a2a" /></mesh>
      <group ref={ref} position={[0, 0.32, 0]}>
        <mesh castShadow><torusGeometry args={[0.22, 0.015, 4, 16]} /><M c="#b33a3a" /></mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation-z={(i * Math.PI) / 4}><boxGeometry args={[0.44, 0.01, 0.01]} /><M c="#b33a3a" /></mesh>
        ))}
      </group>
    </group>
  );
}

function Windmill() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.z += dt * 0.8; });
  return (
    <group>
      <mesh position={[0, 0.18, 0]} castShadow><cylinderGeometry args={[0.07, 0.12, 0.36, 6]} /><M c="#8d5a3b" /></mesh>
      <mesh position={[0, 0.4, 0]} castShadow><coneGeometry args={[0.09, 0.12, 6]} /><M c="#4d3424" /></mesh>
      <group ref={ref} position={[0, 0.34, 0.1]}>
        {[0, 1].map((i) => (
          <mesh key={i} rotation-z={(i * Math.PI) / 2}><boxGeometry args={[0.5, 0.05, 0.01]} /><M c="#f2ead8" /></mesh>
        ))}
      </group>
    </group>
  );
}

function Campanile() {
  return (
    <group>
      <mesh position={[0, 0.3, 0]} castShadow><boxGeometry args={[0.1, 0.6, 0.1]} /><M c="#b5523b" /></mesh>
      <mesh position={[0, 0.64, 0]} castShadow><boxGeometry args={[0.12, 0.08, 0.12]} /><M c="#efe6d6" /></mesh>
      <mesh position={[0, 0.76, 0]} castShadow><coneGeometry args={[0.08, 0.16, 4]} /><M c="#4f7a63" /></mesh>
    </group>
  );
}

function Parthenon() {
  return (
    <group>
      <mesh position={[0, 0.02, 0]} castShadow><boxGeometry args={[0.42, 0.04, 0.26]} /><M c="#e9e2cf" /></mesh>
      {[-0.17, -0.06, 0.06, 0.17].flatMap((x) => [-0.09, 0.09].map((z) => (
        <mesh key={`${x}${z}`} position={[x, 0.14, z]} castShadow><cylinderGeometry args={[0.018, 0.02, 0.2, 5]} /><M c="#f1ebdb" /></mesh>
      )))}
      <mesh position={[0, 0.27, 0]} rotation-z={Math.PI / 2} scale={[0.6, 1, 1]} castShadow><cylinderGeometry args={[0.1, 0.1, 0.44, 3]} /><M c="#e3dac3" /></mesh>
    </group>
  );
}

function Mountain({ snow, s = 1 }: { snow: boolean; s?: number }) {
  return (
    <group scale={s}>
      <mesh position={[0, 0.25, 0]} castShadow><coneGeometry args={[0.38, 0.5, 5]} /><M c="#7d7466" /></mesh>
      <mesh position={[0, 0.42, 0]}><coneGeometry args={[0.15, 0.17, 5]} /><M c={snow ? '#ffffff' : '#f3f3f0'} /></mesh>
    </group>
  );
}

function Tree({ season }: { season: Season }) {
  const leaf = season === 'W' ? '#e9f0f3' : season === 'F' ? '#2f5b3a' : '#2e6b3f';
  return (
    <group>
      <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.02, 0.03, 0.1, 4]} /><M c="#5b4330" /></mesh>
      <mesh position={[0, 0.2, 0]} castShadow><coneGeometry args={[0.1, 0.26, 5]} /><M c={leaf} /></mesh>
    </group>
  );
}

function DecidTree({ season }: { season: Season }) {
  const leaf = season === 'W' ? '#d9dde0' : season === 'F' ? '#d08a32' : '#5d9b45';
  return (
    <group>
      <mesh position={[0, 0.06, 0]}><cylinderGeometry args={[0.02, 0.03, 0.12, 4]} /><M c="#5b4330" /></mesh>
      <mesh position={[0, 0.19, 0]} castShadow><icosahedronGeometry args={[0.1, 0]} /><M c={leaf} /></mesh>
    </group>
  );
}

// ---------- nouveaux monuments (archétypes paramétrables) ----------
function Castle({ wall = '#b9b2a2', roof = '#55606e', s = 1 }: { wall?: string; roof?: string; s?: number }) {
  return (
    <group scale={s}>
      <mesh position={[0, 0.17, 0]} castShadow><boxGeometry args={[0.36, 0.34, 0.36]} /><M c={wall} /></mesh>
      {[[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, 0.22, 0]} castShadow><cylinderGeometry args={[0.07, 0.08, 0.44, 6]} /><M c={wall} /></mesh>
          <mesh position={[0, 0.51, 0]} castShadow><coneGeometry args={[0.095, 0.16, 6]} /><M c={roof} /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.48, 0]} castShadow><boxGeometry args={[0.16, 0.3, 0.16]} /><M c={wall} /></mesh>
      <mesh position={[0, 0.7, 0]} castShadow><coneGeometry args={[0.13, 0.18, 4]} /><M c={roof} /></mesh>
      <mesh position={[0, 0.1, 0.182]}><boxGeometry args={[0.08, 0.13, 0.01]} /><M c="#3b2a1d" /></mesh>
    </group>
  );
}

function Cathedral({ stone = '#cfc3a8', roof = '#5d6470', twin = false, spireColor }: { stone?: string; roof?: string; twin?: boolean; spireColor?: string }) {
  return (
    <group>
      <mesh position={[0, 0.13, -0.1]} castShadow><boxGeometry args={[0.24, 0.26, 0.5]} /><M c={stone} /></mesh>
      <mesh position={[0, 0.3, -0.1]} rotation-z={Math.PI / 4} scale={[1, 1, 1]} castShadow><boxGeometry args={[0.17, 0.17, 0.5]} /><M c={roof} /></mesh>
      {(twin ? [-0.08, 0.08] : [0]).map((x) => (
        <group key={x} position={[x, 0, 0.2]}>
          <mesh position={[0, 0.26, 0]} castShadow><boxGeometry args={[twin ? 0.1 : 0.14, 0.52, twin ? 0.1 : 0.14]} /><M c={stone} /></mesh>
          <mesh position={[0, 0.62, 0]} castShadow><coneGeometry args={[twin ? 0.07 : 0.1, 0.24, 4]} /><M c={spireColor ?? roof} /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.2, 0.15]}><circleGeometry args={[0.05, 8]} /><meshStandardMaterial color="#8fb7d6" emissive="#6a8fb0" emissiveIntensity={0.3} /></mesh>
    </group>
  );
}

function OnionChurch({ wall = '#f1ece0', domes = ['#d9a53a'], main }: { wall?: string; domes?: string[]; main?: string }) {
  const pos: [number, number][] = [[0, 0], [-0.14, -0.12], [0.14, -0.12], [-0.14, 0.12], [0.14, 0.12]];
  return (
    <group>
      <mesh position={[0, 0.13, 0]} castShadow><boxGeometry args={[0.38, 0.26, 0.38]} /><M c={wall} /></mesh>
      {pos.slice(0, domes.length > 1 ? 5 : 1).map(([x, z], i) => {
        const big = i === 0;
        return (
          <group key={i} position={[x, 0.26, z]}>
            <mesh position={[0, big ? 0.12 : 0.07, 0]} castShadow><cylinderGeometry args={[big ? 0.07 : 0.045, big ? 0.07 : 0.045, big ? 0.24 : 0.14, 6]} /><M c={wall} /></mesh>
            <mesh position={[0, big ? 0.3 : 0.18, 0]} scale={[1, 1.25, 1]} castShadow><sphereGeometry args={[big ? 0.09 : 0.06, 7, 5]} /><M c={big && main ? main : domes[i % domes.length]} /></mesh>
            <mesh position={[0, big ? 0.43 : 0.27, 0]}><coneGeometry args={[0.02, 0.08, 4]} /><M c="#e0b43c" /></mesh>
          </group>
        );
      })}
    </group>
  );
}

function Mosque({ wall = '#efe3cc', dome = '#8ea6ad' }: { wall?: string; dome?: string }) {
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow><boxGeometry args={[0.34, 0.2, 0.34]} /><M c={wall} /></mesh>
      <mesh position={[0, 0.2, 0]} castShadow><sphereGeometry args={[0.15, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2]} /><M c={dome} /></mesh>
      {[-0.22, 0.22].map((x) => (
        <group key={x} position={[x, 0, 0.12]}>
          <mesh position={[0, 0.28, 0]} castShadow><cylinderGeometry args={[0.022, 0.028, 0.56, 6]} /><M c={wall} /></mesh>
          <mesh position={[0, 0.6, 0]}><coneGeometry args={[0.03, 0.1, 6]} /><M c={dome} /></mesh>
        </group>
      ))}
    </group>
  );
}

function Lighthouse() {
  const lamp = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (lamp.current) (lamp.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + Math.sin(clock.elapsedTime * 3) * 0.5; });
  return (
    <group>
      <mesh position={[0, 0.04, 0]}><cylinderGeometry args={[0.14, 0.16, 0.08, 7]} /><M c="#8a8478" /></mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, 0.12 + i * 0.12, 0]} castShadow><cylinderGeometry args={[0.07 - i * 0.008, 0.078 - i * 0.008, 0.12, 8]} /><M c={i % 2 ? '#c4473b' : '#f4efe6'} /></mesh>
      ))}
      <mesh ref={lamp} position={[0, 0.6, 0]}><cylinderGeometry args={[0.05, 0.05, 0.08, 8]} /><meshStandardMaterial color="#fff2b0" emissive="#ffd35a" emissiveIntensity={1} /></mesh>
      <mesh position={[0, 0.68, 0]}><coneGeometry args={[0.065, 0.08, 8]} /><M c="#2f3338" /></mesh>
    </group>
  );
}

function Factory() {
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow><boxGeometry args={[0.42, 0.2, 0.26]} /><M c="#8b4a35" /></mesh>
      {[-0.14, 0, 0.14].map((x) => <mesh key={x} position={[x, 0.24, 0]} rotation-z={0.5} castShadow><boxGeometry args={[0.12, 0.06, 0.26]} /><M c="#5d5a55" /></mesh>)}
      {[-0.12, 0.12].map((x) => (
        <group key={x} position={[x, 0, -0.18]}>
          <mesh position={[0, 0.3, 0]} castShadow><cylinderGeometry args={[0.03, 0.045, 0.6, 6]} /><M c="#7a3f2d" /></mesh>
          <Puffs count={5} origin={[0, 0.62, 0]} rise={0.6} spread={0.25} size={0.05} color="#7d7a76" rate={0.35} active={() => true} />
        </group>
      ))}
    </group>
  );
}

function Volcano() {
  return (
    <group>
      <mesh position={[0, 0.25, 0]} castShadow><cylinderGeometry args={[0.1, 0.5, 0.5, 8]} /><M c="#6e5a4b" /></mesh>
      <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.09, 0.1, 0.02, 8]} /><meshStandardMaterial color="#ff6a2a" emissive="#ff4a00" emissiveIntensity={0.8} /></mesh>
      <Puffs count={7} origin={[0, 0.55, 0]} rise={1.0} spread={0.4} size={0.08} color="#9b948c" rate={0.22} active={() => true} />
    </group>
  );
}

function LeaningTower() {
  return (
    <group rotation-z={0.12}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[0, 0.06 + i * 0.1, 0]} castShadow><cylinderGeometry args={[0.085, 0.09, 0.09, 10]} /><M c={i % 2 ? '#f4efe4' : '#e6dfcf'} /></mesh>
      ))}
      <mesh position={[0, 0.66, 0]}><cylinderGeometry args={[0.06, 0.07, 0.08, 10]} /><M c="#f4efe4" /></mesh>
    </group>
  );
}

function Ruins() {
  const cols: [number, number, number][] = [[-0.18, -0.1, 0.4], [-0.06, -0.1, 0.3], [0.06, -0.1, 0.42], [0.18, -0.1, 0.18], [-0.18, 0.1, 0.25], [0.18, 0.1, 0.38]];
  return (
    <group>
      <mesh position={[0, 0.02, 0]}><boxGeometry args={[0.5, 0.04, 0.32]} /><M c="#d8cdb4" /></mesh>
      {cols.map(([x, z, h], i) => <mesh key={i} position={[x, h / 2 + 0.04, z]} castShadow><cylinderGeometry args={[0.025, 0.03, h, 6]} /><M c="#e9e1cd" /></mesh>)}
      <mesh position={[-0.12, 0.46, -0.1]} castShadow><boxGeometry args={[0.2, 0.04, 0.06]} /><M c="#e2d9c3" /></mesh>
    </group>
  );
}

function Palm({ s = 1 }: { s?: number }) {
  return (
    <group scale={s}>
      <mesh position={[0, 0.18, 0]} rotation-z={0.1} castShadow><cylinderGeometry args={[0.015, 0.025, 0.36, 5]} /><M c="#8a6a45" /></mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.sin(i * 1.26) * 0.08 + 0.02, 0.36, Math.cos(i * 1.26) * 0.08]} rotation={[Math.cos(i * 1.26) * 1.0, 0, -Math.sin(i * 1.26) * 1.0]} castShadow>
          <coneGeometry args={[0.04, 0.2, 3]} /><M c="#4f8a3a" />
        </mesh>
      ))}
    </group>
  );
}

function Chalet() {
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow><boxGeometry args={[0.3, 0.2, 0.26]} /><M c="#7a5232" /></mesh>
      <mesh position={[0, 0.27, 0]} rotation-z={Math.PI / 4} castShadow><boxGeometry args={[0.24, 0.24, 0.3]} /><M c="#4a3324" /></mesh>
      <mesh position={[0, 0.12, 0.135]}><boxGeometry args={[0.2, 0.03, 0.02]} /><M c="#c4473b" /></mesh>
    </group>
  );
}

function Crane() {
  return (
    <group>
      <mesh position={[0, 0.3, 0]} castShadow><boxGeometry args={[0.06, 0.6, 0.06]} /><M c="#c4473b" /></mesh>
      <mesh position={[0.12, 0.6, 0]} castShadow><boxGeometry args={[0.5, 0.04, 0.04]} /><M c="#c4473b" /></mesh>
      <mesh position={[0.34, 0.45, 0]}><cylinderGeometry args={[0.004, 0.004, 0.3, 3]} /><M c="#333" /></mesh>
      <mesh position={[0.1, 0.05, 0.2]} castShadow><boxGeometry args={[0.5, 0.1, 0.12]} /><M c="#3b3f45" /></mesh>
    </group>
  );
}

function Trulli() {
  const pos: [number, number][] = [[0, 0], [0.16, 0.05], [-0.15, 0.06], [0.05, -0.15]];
  return (
    <group>
      {pos.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.06, 0]} castShadow><cylinderGeometry args={[0.07, 0.075, 0.12, 8]} /><M c="#f6f2e8" /></mesh>
          <mesh position={[0, 0.18, 0]} castShadow><coneGeometry args={[0.075, 0.14, 8]} /><M c="#8a8a86" /></mesh>
        </group>
      ))}
    </group>
  );
}

function StaveChurch() {
  return (
    <group>
      {[0, 1, 2].map((i) => (
        <group key={i} position={[0, i * 0.15, 0]}>
          <mesh position={[0, 0.07, 0]} castShadow><boxGeometry args={[0.3 - i * 0.08, 0.12, 0.3 - i * 0.08]} /><M c="#3d2a1c" /></mesh>
          <mesh position={[0, 0.16, 0]} castShadow rotation-y={Math.PI / 4}><coneGeometry args={[0.24 - i * 0.06, 0.1, 4]} /><M c="#2b1d14" /></mesh>
        </group>
      ))}
      <mesh position={[0, 0.58, 0]}><coneGeometry args={[0.04, 0.16, 4]} /><M c="#2b1d14" /></mesh>
    </group>
  );
}

function Parliament() {
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow><boxGeometry args={[0.6, 0.2, 0.2]} /><M c="#efe6d2" /></mesh>
      <mesh position={[0, 0.25, 0]} castShadow><cylinderGeometry args={[0.08, 0.09, 0.12, 8]} /><M c="#efe6d2" /></mesh>
      <mesh position={[0, 0.33, 0]} castShadow scale={[1, 1.3, 1]}><sphereGeometry args={[0.08, 8, 5]} /><M c="#c4473b" /></mesh>
      <mesh position={[0, 0.46, 0]}><coneGeometry args={[0.02, 0.1, 4]} /><M c="#efe6d2" /></mesh>
      {[-0.27, -0.13, 0.13, 0.27].map((x) => <mesh key={x} position={[x, 0.26, 0]}><coneGeometry args={[0.025, 0.14, 4]} /><M c="#efe6d2" /></mesh>)}
    </group>
  );
}

function Mole() {
  return (
    <group>
      <mesh position={[0, 0.12, 0]} castShadow><boxGeometry args={[0.24, 0.24, 0.24]} /><M c="#d8ccb2" /></mesh>
      <mesh position={[0, 0.33, 0]} castShadow rotation-y={Math.PI / 4}><cylinderGeometry args={[0.05, 0.17, 0.2, 4]} /><M c="#8d939a" /></mesh>
      <mesh position={[0, 0.6, 0]} castShadow><cylinderGeometry args={[0.005, 0.04, 0.36, 6]} /><M c="#d8ccb2" /></mesh>
    </group>
  );
}

function BelemTower() {
  return (
    <group>
      <mesh position={[0, 0.08, 0.08]} castShadow><boxGeometry args={[0.3, 0.16, 0.18]} /><M c="#efe8d8" /></mesh>
      <mesh position={[0, 0.25, -0.05]} castShadow><boxGeometry args={[0.16, 0.5, 0.16]} /><M c="#f4eee0" /></mesh>
      <mesh position={[0, 0.54, -0.05]}><boxGeometry args={[0.18, 0.04, 0.18]} /><M c="#e2d9c3" /></mesh>
      {[[-0.07, -0.12], [0.07, -0.12], [-0.07, 0.02], [0.07, 0.02]].map(([x, z]) => <mesh key={`${x}${z}`} position={[x, 0.6, z]}><coneGeometry args={[0.025, 0.06, 6]} /><M c="#e2d9c3" /></mesh>)}
    </group>
  );
}

function Vineyard() {
  return (
    <group>
      {[-0.2, -0.1, 0, 0.1, 0.2].map((z) => <mesh key={z} position={[0, 0.025, z]}><boxGeometry args={[0.5, 0.05, 0.04]} /><M c="#4e7d36" /></mesh>)}
      <group position={[0.32, 0, -0.1]} scale={0.6}><Castle wall="#e8dcc0" roof="#5d4b8c" /></group>
    </group>
  );
}

function Ararat() {
  return (
    <group>
      <mesh position={[0, 0.35, 0]} castShadow><coneGeometry args={[0.6, 0.7, 7]} /><M c="#7d7466" /></mesh>
      <mesh position={[0, 0.6, 0]}><coneGeometry args={[0.25, 0.22, 7]} /><M c="#ffffff" /></mesh>
    </group>
  );
}

function Arch() {
  return (
    <group>
      {[-0.14, 0.14].map((x) => <mesh key={x} position={[x, 0.16, 0]} castShadow><boxGeometry args={[0.08, 0.32, 0.1]} /><M c="#d9b98a" /></mesh>)}
      <mesh position={[0, 0.35, 0]} castShadow><boxGeometry args={[0.38, 0.08, 0.1]} /><M c="#d9b98a" /></mesh>
      <group position={[0.3, 0, 0.1]} scale={0.8}><Palm /></group>
      <group position={[-0.3, 0, 0.12]} scale={0.7}><Palm /></group>
    </group>
  );
}

function Kasbah() {
  return (
    <group>
      {[[0, 0, 0.18], [0.16, 0.08, 0.12], [-0.15, 0.05, 0.14], [0.05, -0.15, 0.1]].map(([x, z, h], i) => (
        <mesh key={i} position={[x, h / 2, z]} castShadow><boxGeometry args={[0.16, h, 0.16]} /><M c="#c9895a" /></mesh>
      ))}
      <group position={[0.3, 0, 0.1]}><Palm /></group>
      <group position={[-0.32, 0, -0.08]} scale={0.8}><Palm /></group>
    </group>
  );
}

function Spire({ color = '#e0b43c' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.12, 0]} castShadow><boxGeometry args={[0.28, 0.24, 0.2]} /><M c="#f1d3a3" /></mesh>
      <mesh position={[0, 0.34, 0]} castShadow><boxGeometry args={[0.1, 0.2, 0.1]} /><M c="#f1d3a3" /></mesh>
      <mesh position={[0, 0.64, 0]} castShadow><cylinderGeometry args={[0.003, 0.05, 0.42, 6]} /><M c={color} /></mesh>
    </group>
  );
}

function Fortress() {
  return (
    <group>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <group key={i}>
            <mesh position={[Math.sin(a) * 0.25, 0.09, Math.cos(a) * 0.25]} rotation-y={a} castShadow><boxGeometry args={[0.26, 0.18, 0.05]} /><M c="#a39a88" /></mesh>
            <mesh position={[Math.sin(a + 0.52) * 0.29, 0.12, Math.cos(a + 0.52) * 0.29]} castShadow><cylinderGeometry args={[0.04, 0.05, 0.24, 6]} /><M c="#968d7c" /></mesh>
          </group>
        );
      })}
      <mesh position={[0, 0.2, 0]} castShadow><boxGeometry args={[0.14, 0.4, 0.14]} /><M c="#a39a88" /></mesh>
    </group>
  );
}

function Tower({ color = '#c9b48a', roof = '#3f5f4f' }: { color?: string; roof?: string }) {
  return (
    <group>
      <mesh position={[0, 0.12, 0]} castShadow><boxGeometry args={[0.36, 0.24, 0.22]} /><M c={color} /></mesh>
      <mesh position={[0, 0.38, 0]} castShadow><boxGeometry args={[0.11, 0.3, 0.11]} /><M c={color} /></mesh>
      <mesh position={[0, 0.6, 0]} castShadow><coneGeometry args={[0.09, 0.16, 4]} /><M c={roof} /></mesh>
      <mesh position={[0, 0.42, 0.058]}><circleGeometry args={[0.035, 8]} /><meshBasicMaterial color="#fff6dc" /></mesh>
    </group>
  );
}

/** Un monument par territoire (quand il y a quelque chose d'emblématique à montrer). */
const LANDMARKS: Record<string, { el: () => ReactNode; at?: [number, number]; s?: number }> = {
  par: { el: () => <Eiffel />, s: 1.3 },
  lon: { el: () => <BigBen />, at: [0.6, 52.0], s: 1.1 },
  mos: { el: () => <Kremlin />, at: [39.5, 55.0], s: 1.3 },
  ber: { el: () => <BrandenburgGate />, at: [12.0, 53.3], s: 1.2 },
  rom: { el: () => <Colosseum />, s: 1.2 },
  con: { el: () => <HagiaSophia />, at: [28.0, 41.0], s: 1.2 },
  vie: { el: () => <Riesenrad />, at: [15.2, 48.2], s: 1.1 },
  hol: { el: () => <Windmill />, at: [5.0, 52.8], s: 1.2 },
  ven: { el: () => <Campanile />, at: [12.3, 45.8] },
  gre: { el: () => <Parthenon />, at: [22.7, 38.3], s: 1.2 },
  cly: { el: () => <Crane /> },
  edi: { el: () => <Castle wall="#8d8679" roof="#3d434b" /> },
  lvp: { el: () => <Tower color="#d8ccb2" roof="#3f7a5f" /> },
  yor: { el: () => <Cathedral twin stone="#d4c8ad" /> },
  wal: { el: () => <Castle wall="#9a9384" roof="#4d555e" /> },
  bre: { el: () => <Lighthouse />, s: 1.2 },
  pic: { el: () => <Cathedral stone="#d8ccb2" /> },
  bur: { el: () => <Vineyard /> },
  gas: { el: () => <Castle wall="#e8dcc0" roof="#4d5a6e" s={0.9} /> },
  mar: { el: () => <Cathedral stone="#e9dcc4" spireColor="#e0b43c" /> },
  bel: { el: () => <Tower color="#c9a86a" roof="#3d3f45" /> },
  ruh: { el: () => <Factory /> },
  kie: { el: () => <Lighthouse /> },
  mun: { el: () => <Cathedral twin stone="#b5654a" spireColor="#3f7a5f" /> },
  sil: { el: () => <Castle wall="#b9a58a" roof="#7a3f2d" /> },
  pru: { el: () => <Castle wall="#9e4a35" roof="#5d2b20" /> },
  den: { el: () => <Castle wall="#d8ccb2" roof="#5f9e8c" /> },
  swe: { el: () => <Castle wall="#e1c48a" roof="#3d434b" s={0.9} /> },
  nwy: { el: () => <StaveChurch /> },
  fin: { el: () => <OnionChurch wall="#f6f6f2" domes={['#3f7a5f']} /> },
  stp: { el: () => <Spire /> },
  lvn: { el: () => <Cathedral stone="#c9a582" spireColor="#3f7a5f" /> },
  war: { el: () => <Castle wall="#c9705a" roof="#3f6a5a" /> },
  ukr: { el: () => <OnionChurch domes={['#3f7a5f', '#d9a53a']} main="#d9a53a" /> },
  sev: { el: () => <Lighthouse /> },
  gal: { el: () => <Cathedral stone="#d8ccb2" spireColor="#3f7a5f" /> },
  boh: { el: () => <Castle wall="#e6dccb" roof="#3f7a5f" /> },
  bud: { el: () => <Parliament /> },
  tyr: { el: () => <Chalet /> },
  tri: { el: () => <Castle wall="#f4f0e6" roof="#9aa1a8" s={0.85} /> },
  pie: { el: () => <Mole /> },
  tus: { el: () => <LeaningTower /> },
  apu: { el: () => <Trulli /> },
  nap: { el: () => <Volcano />, at: [14.6, 40.6] },
  ser: { el: () => <Fortress /> },
  alb: { el: () => <Castle wall="#b5a58a" roof="#6e4a35" s={0.85} /> },
  bul: { el: () => <OnionChurch wall="#e8d6b8" domes={['#5b6f8c']} /> },
  rum: { el: () => <Castle wall="#e8dcc8" roof="#7a2e22" /> },
  ank: { el: () => <Mosque /> },
  smy: { el: () => <Ruins /> },
  arm: { el: () => <Ararat />, at: [43.6, 39.8] },
  syr: { el: () => <Arch /> },
  spa: { el: () => <Windmill />, s: 1.1 },
  por: { el: () => <BelemTower /> },
  naf: { el: () => <Kasbah /> },
  tun: { el: () => <Mosque wall="#f6f2ea" dome="#f6f2ea" /> },
};

/** Emplacement d'un monument : celui de la mise en page du territoire (hors du nom et des pions). */
function landmarkSpot(prov: string, at?: [number, number]): [number, number] {
  if (at) return geoXZ(at[0], at[1]);
  return layoutOf(prov).landmark;
}

export const LANDMARK_SPOTS: Record<string, [number, number]> = Object.fromEntries(
  Object.entries(LANDMARKS).map(([p, l]) => [p, landmarkSpot(p, l.at)]),
);

// ---------- forêts (instanciées) ----------
function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

interface TreeSpot { x: number; z: number; s: number; r: number; kind: 'pine' | 'oak' | 'palm' }

// ---------- routes entre les villes (vue Diplomate) ----------
const ROAD_CELL = 0.15;
/** Ville d'un territoire : son centre de ravitaillement, sinon l'emplacement du pion. */
const cityOf = (id: string): [number, number] => { const l = layoutOf(id); return PROV[id].sc ? l.flag : l.unit; };
function roadLines(): [number, number][][] {
  const out: [number, number][][] = [];
  const onLand = (x: number, z: number) => { const p = provinceAt(x, z); return p ? PROV[p].type !== 'sea' : isNeutralLand(x, z); };
  for (const p of PROVINCES) {
    if (p.type === 'sea') continue;
    for (const q of ARMY_ADJ.get(p.id) ?? []) {
      if (q <= p.id || PROV[q].type === 'sea') continue;
      const [ax, az] = cityOf(p.id), [bx, bz] = cityOf(q);
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 6) continue;
      // légère courbe, toujours la même pour une paire donnée
      let h = 0; for (const c of p.id + q) h = (h * 31 + c.charCodeAt(0)) % 997;
      const bend = ((h / 997) - 0.5) * 0.35 * len;
      const mx = (ax + bx) / 2 - ((bz - az) / len) * bend, mz = (az + bz) / 2 + ((bx - ax) / len) * bend;
      const n = Math.max(8, Math.ceil(len / 0.12));
      const pts: [number, number][] = [];
      let ok = true;
      for (let i = 0; i <= n; i++) {
        const t = i / n, u = 1 - t;
        const x = u * u * ax + 2 * u * t * mx + t * t * bx, z = u * u * az + 2 * u * t * mz + t * t * bz;
        if (!onLand(x, z)) { ok = false; break; }
        pts.push([x, z]);
      }
      if (ok) out.push(pts);
    }
  }
  return out;
}
const ROADS = roadLines();
const ROAD_GRID = new Set(ROADS.flatMap((l) => l.map(([x, z]) => `${Math.round(x / ROAD_CELL)},${Math.round(z / ROAD_CELL)}`)));

function Roads() {
  const k = useContext(ReliefK);
  const geo = useMemo(() => {
    const pos: number[] = [], idx: number[] = [];
    const W = 0.035;
    for (const line of ROADS) {
      const base = pos.length / 3;
      line.forEach(([x, z], i) => {
        const [x0, z0] = line[Math.max(0, i - 1)], [x1, z1] = line[Math.min(line.length - 1, i + 1)];
        const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l * W, nz = dx / l * W;
        const y = surfaceAt(x, z) + 0.006;
        pos.push(x + nx, y, z + nz, x - nx, y, z - nz);
        if (i) { const k = base + i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [k]);
  return (
    <mesh geometry={geo} receiveShadow raycast={() => null}>
      <meshStandardMaterial color="#b39a6b" roughness={1} polygonOffset polygonOffsetFactor={-1} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Emplacements à garder libres (pions, centres, noms, palais, monuments). */
function decorBlockers(): [number, number, number][] {
  const blockers: [number, number, number][] = [];
  for (const p of PROVINCES) {
    const l = layoutOf(p.id);
    blockers.push([l.unit[0], l.unit[1], 0.42]);
    if (p.sc) blockers.push([l.flag[0], l.flag[1], 0.25]);
    blockers.push([l.label.x, l.label.z, 0.3]);
  }
  for (const [x, z] of Object.values(PALACE_XZ)) blockers.push([x, z, 1.2]);
  for (const [x, z] of Object.values(LANDMARK_SPOTS)) blockers.push([x, z, 0.5]);
  return blockers;
}

interface PeakSpot { x: number; z: number; s: number; r: number }
let peakCache: PeakSpot[] | null = null;
/** Montagnes posées sur les vrais massifs (Alpes, Pyrénées, Carpates, Scandinavie…), d'après l'altitude. */
function peakSpots(): PeakSpot[] {
  if (peakCache) return peakCache;
  const rand = rng(1815);
  const blockers = decorBlockers();
  const out: PeakSpot[] = [];
  for (let x = -24; x < 25; x += 0.28) {
    for (let z = -23; z < 23; z += 0.28) {
      const px = x + (rand() - 0.5) * 0.22, pz = z + (rand() - 0.5) * 0.22;
      const rel = reliefAt(px, pz);
      if (rel < 0.3 || rand() > Math.min(0.9, (rel - 0.3) * 4)) continue;
      const prov = provinceAt(px, pz);
      if (!(prov && PROV[prov].type !== 'sea') && !isNeutralLand(px, pz)) continue;
      const s = 0.45 + rel * 0.9 + rand() * 0.2;
      if (blockers.some(([bx, bz, r]) => Math.hypot(bx - px, bz - pz) < r + s * 0.12)) continue;
      out.push({ x: px, z: pz, s, r: rand() * Math.PI * 2 });
    }
  }
  peakCache = out;
  return out;
}

function Peaks({ season }: { season: Season }) {
  const k = useContext(ReliefK);
  const spots = useMemo(() => peakSpots(), []);
  const rock = useMemo(() => new THREE.ConeGeometry(0.16, 0.2, 5).translate(0, 0.08, 0), []);
  const cap = useMemo(() => new THREE.ConeGeometry(0.068, 0.075, 5).translate(0, 0.143, 0), []);
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)];
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach((sp, i) => {
      m.compose(new THREE.Vector3(sp.x, surfaceAt(sp.x, sp.z) - 0.01, sp.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sp.r), new THREE.Vector3(sp.s, sp.s * 0.85, sp.s));
      for (const r of refs) r.current!.setMatrixAt(i, m);
    });
    for (const r of refs) r.current!.instanceMatrix.needsUpdate = true;
  }, [spots, k]);
  return (
    <group>
      <instancedMesh ref={refs[0]} args={[rock, undefined, spots.length]} castShadow receiveShadow raycast={() => null}>
        <meshStandardMaterial color="#8a8172" flatShading roughness={1} />
      </instancedMesh>
      <instancedMesh ref={refs[1]} args={[cap, undefined, spots.length]} raycast={() => null}>
        <meshStandardMaterial color={season === 'S' ? '#f3f3f0' : '#ffffff'} flatShading roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

function treeSpots(): TreeSpot[] {
  const rand = rng(1901);
  const out: TreeSpot[] = [];
  const blockers = decorBlockers();
  for (const pk of peakSpots()) blockers.push([pk.x, pk.z, pk.s * 0.17]);
  for (let x = -22; x < 24; x += 0.2) {
    for (let z = -22; z < 21; z += 0.2) {
      const px = x + (rand() - 0.5) * 0.18, pz = z + (rand() - 0.5) * 0.18;
      const lat = 50 - pz;
      const dens = lat > 58 ? 0.62 : lat > 54 ? 0.48 : lat > 47 ? 0.34 : lat > 41 ? 0.24 : 0.1;
      if (rand() > dens) continue;
      const prov = provinceAt(px, pz);
      if (!(prov && PROV[prov].type !== 'sea') && !isNeutralLand(px, pz)) continue;
      if (prov === null && (lat < 33 || px > 22)) continue; // pas d'arbres dans le désert
      if (ROAD_GRID.has(`${Math.round(px / ROAD_CELL)},${Math.round(pz / ROAD_CELL)}`)) continue; // pas d'arbre sur la route
      if (blockers.some(([bx, bz, r]) => Math.hypot(bx - px, bz - pz) < r)) continue;
      const kind = lat > 55 ? (rand() < 0.85 ? 'pine' : 'oak') : lat > 46 ? (rand() < 0.35 ? 'pine' : 'oak') : lat > 38 ? 'oak' : 'palm';
      out.push({ x: px, z: pz, s: 0.75 + rand() * 0.6, r: rand() * Math.PI * 2, kind });
    }
  }
  return out;
}

const LEAF: Record<Season, Record<TreeSpot['kind'], string>> = {
  S: { pine: '#2e6b3f', oak: '#5d9b45', palm: '#4f8a3a' },
  F: { pine: '#2f5b3a', oak: '#d08a32', palm: '#5f8a3a' },
  W: { pine: '#dfe9ec', oak: '#c9cfd2', palm: '#4f7a3a' },
};

function Forest({ season }: { season: Season }) {
  const spots = useMemo(() => treeSpots(), []);
  const groups = useMemo(() => ({
    pine: spots.filter((s) => s.kind === 'pine'),
    oak: spots.filter((s) => s.kind === 'oak'),
    palm: spots.filter((s) => s.kind === 'palm'),
  }), [spots]);
  return (
    <group>
      <Instanced spots={groups.pine} geo={useMemo(() => new THREE.ConeGeometry(0.1, 0.3, 5).translate(0, 0.22, 0), [])} color={LEAF[season].pine} />
      <Instanced spots={groups.pine} geo={useMemo(() => new THREE.ConeGeometry(0.075, 0.2, 5).translate(0, 0.36, 0), [])} color={LEAF[season].pine} />
      <Instanced spots={groups.oak} geo={useMemo(() => new THREE.IcosahedronGeometry(0.11, 0).translate(0, 0.2, 0), [])} color={LEAF[season].oak} />
      <Instanced spots={groups.palm} geo={useMemo(() => new THREE.ConeGeometry(0.12, 0.08, 5).translate(0, 0.32, 0), [])} color={LEAF[season].palm} />
      <Instanced spots={spots} geo={useMemo(() => new THREE.CylinderGeometry(0.015, 0.025, 0.2, 4).translate(0, 0.1, 0), [])} color="#5b4330" />
    </group>
  );
}

function Instanced({ spots, geo, color }: { spots: TreeSpot[]; geo: THREE.BufferGeometry; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const k = useContext(ReliefK);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach((s, i) => {
      const y = surfaceAt(s.x, s.z) - 0.01;
      m.compose(new THREE.Vector3(s.x, y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.r), new THREE.Vector3(s.s * 0.45, s.s * 0.4, s.s * 0.45));
      ref.current!.setMatrixAt(i, m);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [spots, k]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, spots.length]} castShadow receiveShadow>
      <meshStandardMaterial color={color} flatShading />
    </instancedMesh>
  );
}

/** Monuments gardés dans la vue Ordres épurée : un repère par capitale. */
const SPARSE_LANDMARKS = new Set(['par', 'lon', 'ber', 'mos', 'rom', 'vie', 'con']);

export function Decor({ season, sparse }: { season: Season; sparse?: boolean }) {
  useContext(ReliefK); // reposer les monuments quand le relief change d'échelle
  if (sparse) {
    return (
      <group>
        {Object.entries(LANDMARKS).filter(([p]) => SPARSE_LANDMARKS.has(p)).map(([p, l]) => {
          // vue Ordres : pas de palais affiché, le monument de la capitale prend sa place
          const pw = POWERS.find((w) => CAPITAL[w] === p);
          const [x, z] = pw ? PALACE_XZ[pw] : LANDMARK_SPOTS[p];
          return <group key={p} position={[x, surfaceAt(x, z), z]} scale={(l.s ?? 1) * 0.8}>{l.el()}</group>;
        })}
      </group>
    );
  }
  return (
    <group>
      {Object.entries(LANDMARKS).map(([p, l]) => {
        const [x, z] = LANDMARK_SPOTS[p];
        // vue Diplomate : décor plus petit et plus plat, pour que les diplomates ressortent
        const k = (l.s ?? 1) * 0.42;
        return <group key={p} position={[x, surfaceAt(x, z), z]} scale={[k, k * 0.8, k]}>{l.el()}</group>;
      })}
      <Roads />
      <Peaks season={season} />
      <Forest season={season} />
    </group>
  );
}

// Montagnes (longitude, latitude, taille)
const MOUNTAINS: [number, number, number][] = [
  [8.0, 46.6, 1.1], [7.0, 46.2, 0.9], [9.3, 46.6, 1], [11.0, 47.0, 1], [12.6, 46.9, 0.8],
  [0.5, 42.8, 0.8], [-1.0, 43.0, 0.7], [1.8, 42.6, 0.7],
  [24.5, 47.2, 0.7], [23.0, 48.3, 0.6], [25.5, 45.7, 0.7],
  [43.5, 43.0, 1], [41.5, 43.3, 0.9],
  [12.0, 64.5, 0.8], [9.5, 62.2, 0.9], [15.5, 67.5, 0.8], [7.5, 60.5, 0.7],
  [-4.8, 57.2, 0.6], [-4.0, 40.8, 0.5], [-5.5, 37.2, 0.5], [21.2, 42.8, 0.6], [20.2, 40.5, 0.5],
  [-4.5, 31.5, 0.7], [-6.0, 31.0, 0.7], [33.0, 37.3, 0.6], [40.0, 39.5, 0.7],
];
