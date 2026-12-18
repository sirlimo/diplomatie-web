// Décors iconiques low poly posés sur la carte (tour Eiffel, Big Ben, Kremlin…), montagnes et forêts.
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Season } from '@diplo/shared';
import { LAND_H } from '../mapGeo';

const KX = Math.cos((50 * Math.PI) / 180);
export const geoPos = (lon: number, lat: number, h = LAND_H): [number, number, number] => [(lon - 12) * KX, h, -(lat - 50)];

const M = ({ c, rough = 0.9 }: { c: string; rough?: number }) => <meshStandardMaterial color={c} flatShading roughness={rough} />;

function At({ lon, lat, s = 1, ry = 0, children }: { lon: number; lat: number; s?: number; ry?: number; children: ReactNode }) {
  return <group position={geoPos(lon, lat)} scale={s} rotation-y={ry}>{children}</group>;
}

function Eiffel() {
  const c = '#6b4f36';
  return (
    <group>
      <mesh position={[0, 0.12, 0]} castShadow><cylinderGeometry args={[0.12, 0.28, 0.24, 4]} /><M c={c} /></mesh>
      <mesh position={[0, 0.25, 0]} castShadow><boxGeometry args={[0.26, 0.03, 0.26]} /><M c={c} /></mesh>
      <mesh position={[0, 0.42, 0]} castShadow><cylinderGeometry args={[0.05, 0.12, 0.32, 4]} /><M c={c} /></mesh>
      <mesh position={[0, 0.72, 0]} castShadow><cylinderGeometry args={[0.012, 0.05, 0.32, 4]} /><M c={c} /></mesh>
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

function Colosseum() {
  return (
    <group>
      <mesh position={[0, 0.13, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.3, 0.26, 12, 1, true]} />
        <meshStandardMaterial color="#d6b98c" flatShading side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.28, 12]} /><M c="#c9a86f" /></mesh>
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

// Positions (longitude, latitude), vérifiées pour tomber dans le bon territoire
const MOUNTAINS: [number, number, number][] = [
  [8.0, 46.6, 1.1], [7.0, 46.2, 0.9], [9.3, 46.6, 1], [11.0, 47.0, 1], [12.6, 46.9, 0.8], // Alpes
  [0.5, 42.8, 0.8], [-1.0, 43.0, 0.7], [1.8, 42.6, 0.7], // Pyrénées
  [24.5, 47.2, 0.7], [23.0, 48.3, 0.6], [25.5, 45.7, 0.7], // Carpates
  [43.5, 43.0, 1], [41.5, 43.3, 0.9], // Caucase
  [12.0, 64.5, 0.8], [9.5, 62.2, 0.9], [15.5, 67.5, 0.8], [7.5, 60.5, 0.7], // Scandinavie
  [-4.8, 57.2, 0.6], // Highlands
  [-4.0, 40.8, 0.5], [-5.5, 37.2, 0.5], // Espagne
  [21.2, 42.8, 0.6], [20.2, 40.5, 0.5], // Balkans
  [-4.5, 31.5, 0.7], [-6.0, 31.0, 0.7], // Atlas
  [33.0, 37.3, 0.6], [40.0, 39.5, 0.7], // Anatolie
];
const PINES: [number, number][] = [
  [15.0, 61.5], [16.5, 62.5], [14.0, 59.0], [18.5, 65.0], [26.5, 64.0], [28.5, 62.0], [25.0, 66.0], [24.0, 61.5],
  [33.0, 61.0], [37.0, 62.5], [42.0, 64.5], [30.0, 58.5], [40.5, 58.0], [44.0, 60.0], [35.0, 57.5],
  [10.0, 60.0], [12.0, 62.0], [29.0, 56.0], [26.0, 58.0],
];
const OAKS: [number, number][] = [
  [10.0, 50.8], [9.0, 51.6], [13.0, 50.6], [18.5, 50.5], [22.0, 51.5], [27.0, 52.0], [31.0, 51.5],
  [3.5, 47.5], [0.0, 46.5], [5.5, 49.5], [17.5, 46.0], [14.5, 48.8], [-2.0, 52.5], [25.0, 50.0],
];

export function Decor({ season }: { season: Season }) {
  const snow = season !== 'S';
  const trees = useMemo(() => [
    ...PINES.map(([lo, la], i) => ({ lo, la, k: 'p', r: i * 1.7 })),
    ...OAKS.map(([lo, la], i) => ({ lo, la, k: 'o', r: i * 2.3 })),
  ], []);
  return (
    <group>
      <At lon={1.3} lat={47.7} s={1.3}><Eiffel /></At>
      <At lon={0.6} lat={52.0} s={1.1}><BigBen /></At>
      <At lon={39.5} lat={55.0} s={1.3}><Kremlin /></At>
      <At lon={12.0} lat={53.3} s={1.2}><BrandenburgGate /></At>
      <At lon={13.3} lat={41.7}><Colosseum /></At>
      <At lon={28.0} lat={41.0} s={1.2}><HagiaSophia /></At>
      <At lon={15.2} lat={48.2} s={1.1} ry={0.5}><Riesenrad /></At>
      <At lon={5.0} lat={52.8} s={1.2}><Windmill /></At>
      <At lon={12.3} lat={45.8}><Campanile /></At>
      <At lon={22.7} lat={38.3} s={1.2}><Parthenon /></At>
      {MOUNTAINS.map(([lo, la, s], i) => <At key={`m${i}`} lon={lo} lat={la} s={s} ry={i}><Mountain snow={snow} /></At>)}
      {trees.map((t, i) => (
        <At key={`t${i}`} lon={t.lo} lat={t.la} ry={t.r}>
          {t.k === 'p' ? (
            <group><Tree season={season} /><group position={[0.18, 0, 0.1]} scale={0.8}><Tree season={season} /></group><group position={[-0.12, 0, 0.16]} scale={0.7}><Tree season={season} /></group></group>
          ) : (
            <group><DecidTree season={season} /><group position={[0.16, 0, -0.1]} scale={0.8}><DecidTree season={season} /></group></group>
          )}
        </At>
      ))}
    </group>
  );
}
