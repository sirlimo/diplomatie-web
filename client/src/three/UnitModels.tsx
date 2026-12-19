// Pions animés : char d'assaut (armée) et vapeur à aubes (flotte).
// Chaque pièce mobile est séparée pour pouvoir l'animer (chenilles, tourelle, recul du canon, aubes, fumée).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/** État d'animation d'une unité, modifié à chaque image par la scène. */
export interface UnitAnim {
  moving: number; // 0..1
  fireAt: number; // horodatage (ms) du dernier tir, -1 sinon
  aim: number; // angle de la tourelle par rapport à la caisse
}
export const idleAnim = (): UnitAnim => ({ moving: 0, fireAt: -1, aim: 0 });

const mat = (c: string, ghost?: boolean, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color: c, flatShading: true, transparent: ghost, opacity: ghost ? 0.5 : 1, ...extra });

/** Bouffées de fumée réutilisables. */
/** Effets (fumée, éclairs, sillage) : jamais cliquables. */
const noRay = () => null;

export function Puffs({ count, origin, rise, spread, size, color, rate, active }: {
  count: number; origin: [number, number, number]; rise: number; spread: number; size: number; color: string; rate: number;
  active: () => boolean;
}) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const seeds = useMemo(() => [...Array(count)].map((_, i) => ({ off: i / count, dx: (Math.random() - 0.5) * spread, dz: (Math.random() - 0.5) * spread })), [count, spread]);
  const mats = useMemo(() => seeds.map(() => new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.6, flatShading: true, depthWrite: false })), [seeds, color]);
  useFrame(({ clock }) => {
    const on = active();
    seeds.forEach((s, i) => {
      const mesh = refs.current[i];
      if (!mesh) return;
      const t = (clock.elapsedTime * rate + s.off) % 1;
      mesh.visible = on;
      mesh.position.set(origin[0] + s.dx * t, origin[1] + t * rise, origin[2] + s.dz * t - t * 0.15);
      mesh.scale.setScalar(size * (0.4 + t * 1.4));
      mats[i].opacity = 0.55 * (1 - t);
    });
  });
  return <group>{seeds.map((_, i) => <mesh key={i} ref={(r) => { refs.current[i] = r; }} material={mats[i]} raycast={noRay}><icosahedronGeometry args={[1, 0]} /></mesh>)}</group>;
}

export function TankModel({ color, ghost, anim }: { color: string; ghost?: boolean; anim?: React.MutableRefObject<UnitAnim> }) {
  const body = useRef<THREE.Group>(null);
  const turret = useRef<THREE.Group>(null);
  const barrel = useRef<THREE.Mesh>(null);
  const flash = useRef<THREE.Mesh>(null);
  const smoke = useRef<THREE.Group>(null);
  const wheels = useRef<THREE.Group>(null);
  const treadL = useRef<THREE.Mesh>(null), treadR = useRef<THREE.Mesh>(null);
  const m = useMemo(() => ({
    hull: mat(color, ghost), dark: mat('#2b2d2f', ghost), track: mat('#3a3a36', ghost), metal: mat('#6d6f66', ghost),
    wheel: mat('#55574f', ghost), trim: mat(new THREE.Color(color).multiplyScalar(0.7).getStyle(), ghost),
  }), [color, ghost]);
  const treadTex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 8; c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#3a3a36'; ctx.fillRect(0, 0, 8, 64);
    ctx.fillStyle = '#23241f'; for (let i = 0; i < 64; i += 8) ctx.fillRect(0, i, 8, 3);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3);
    return t;
  }, []);
  const treadMat = useMemo(() => new THREE.MeshStandardMaterial({ map: treadTex, flatShading: true, transparent: ghost, opacity: ghost ? 0.5 : 1 }), [treadTex, ghost]);

  useFrame(({ clock }, dt) => {
    const a = anim?.current;
    const mv = a?.moving ?? 0;
    const t = clock.elapsedTime;
    if (body.current) {
      body.current.position.y = 0.02 + Math.sin(t * 22) * 0.01 * mv;
      body.current.rotation.x = Math.sin(t * 9) * 0.03 * mv;
    }
    treadTex.offset.y -= dt * 2.2 * mv;
    if (wheels.current) wheels.current.children.forEach((w) => { w.rotation.x -= dt * 9 * mv; });
    if (turret.current) turret.current.rotation.y += ((a?.aim ?? 0) - turret.current.rotation.y) * Math.min(1, dt * 6);
    const since = a && a.fireAt > 0 ? (performance.now() - a.fireAt) / 1000 : 99;
    if (barrel.current) barrel.current.position.z = 0.36 - (since < 0.35 ? Math.sin((since / 0.35) * Math.PI) * 0.08 : 0);
    if (flash.current) {
      flash.current.visible = since < 0.12;
      flash.current.scale.setScalar(0.6 + since * 6);
    }
    if (smoke.current) {
      smoke.current.visible = since < 1.4;
      smoke.current.children.forEach((c, i) => {
        const k = Math.min(1, since / 1.4);
        c.position.set((i - 1) * 0.05 * k, 0.05 + k * 0.35 + i * 0.03, 0.62 + k * 0.25);
        c.scale.setScalar(0.05 + k * 0.12);
        ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.7 * (1 - k);
      });
    }
  });

  return (
    <group scale={0.85}>
      <group ref={body}>
        {/* chenilles */}
        {[-0.2, 0.2].map((x, i) => (
          <group key={x} position={[x, 0.09, 0]}>
            <mesh ref={i ? treadR : treadL} castShadow material={treadMat}><boxGeometry args={[0.13, 0.16, 0.66]} /></mesh>
            <mesh position={[0, 0.0, 0.33]} rotation-z={Math.PI / 2} material={m.track}><cylinderGeometry args={[0.08, 0.08, 0.13, 8]} /></mesh>
            <mesh position={[0, 0.0, -0.33]} rotation-z={Math.PI / 2} material={m.track}><cylinderGeometry args={[0.08, 0.08, 0.13, 8]} /></mesh>
          </group>
        ))}
        <group ref={wheels}>
          {[-0.21, 0.21].flatMap((x) => [-0.2, 0, 0.2].map((z) => (
            <mesh key={`${x}${z}`} position={[x * 1.38, 0.08, z]} rotation-z={Math.PI / 2} material={m.wheel}><cylinderGeometry args={[0.055, 0.055, 0.02, 8]} /></mesh>
          )))}
        </group>
        {/* caisse */}
        <mesh position={[0, 0.21, -0.02]} castShadow material={m.hull}><boxGeometry args={[0.36, 0.13, 0.6]} /></mesh>
        <mesh position={[0, 0.2, 0.31]} rotation-x={-0.6} castShadow material={m.trim}><boxGeometry args={[0.34, 0.04, 0.14]} /></mesh>
        <mesh position={[0.15, 0.29, -0.24]} material={m.dark}><boxGeometry args={[0.06, 0.04, 0.08]} /></mesh>
        {/* tourelle */}
        <group ref={turret} position={[0, 0.3, -0.02]}>
          <mesh castShadow material={m.hull}><cylinderGeometry args={[0.13, 0.15, 0.1, 7]} /></mesh>
          <mesh position={[0, 0.07, -0.02]} material={m.trim}><cylinderGeometry args={[0.06, 0.07, 0.04, 7]} /></mesh>
          <mesh ref={barrel} position={[0, 0.01, 0.36]} rotation-x={Math.PI / 2} castShadow material={m.metal}><cylinderGeometry args={[0.022, 0.026, 0.4, 6]} /></mesh>
          <mesh ref={flash} raycast={noRay} position={[0, 0.01, 0.6]} visible={false}>
            <icosahedronGeometry args={[0.07, 0]} /><meshBasicMaterial color="#ffd35a" />
          </mesh>
          <group ref={smoke} visible={false}>
            {[0, 1, 2].map((i) => <mesh key={i} raycast={noRay}><icosahedronGeometry args={[1, 0]} /><meshStandardMaterial color="#c9c4b8" transparent opacity={0.6} depthWrite={false} flatShading /></mesh>)}
          </group>
          <mesh position={[-0.08, 0.2, -0.08]} material={m.dark}><cylinderGeometry args={[0.006, 0.006, 0.3, 3]} /></mesh>
        </group>
      </group>
    </group>
  );
}

export function SteamshipModel({ color, ghost, anim }: { color: string; ghost?: boolean; anim?: React.MutableRefObject<UnitAnim> }) {
  const ship = useRef<THREE.Group>(null);
  const paddles = useRef<THREE.Group[]>([]);
  const wake = useRef<THREE.Mesh>(null);
  const gun = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  const m = useMemo(() => ({
    hull: mat('#1f2328', ghost), stripe: mat('#a33a2c', ghost), deck: mat('#b89065', ghost), cabin: mat('#efe7d6', ghost),
    funnel: mat(color, ghost), top: mat('#16181a', ghost), wood: mat('#5b3a22', ghost), paddle: mat('#7a2e22', ghost),
  }), [color, ghost]);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const a = anim?.current;
    const mv = a?.moving ?? 0;
    if (ship.current) {
      ship.current.rotation.z = Math.sin(t * 1.3) * 0.05;
      ship.current.rotation.x = Math.sin(t * 1.1 + 1) * 0.03;
      ship.current.position.y = Math.sin(t * 1.7) * 0.012;
    }
    paddles.current.forEach((p) => { if (p) p.rotation.x -= dt * (1.2 + mv * 7); });
    if (wake.current) {
      wake.current.scale.set(1, 1, 0.2 + mv * 1.4);
      (wake.current.material as THREE.MeshBasicMaterial).opacity = 0.15 + mv * 0.45;
    }
    if (gun.current && a) gun.current.rotation.y += (a.aim - gun.current.rotation.y) * Math.min(1, dt * 6);
    const since = a && a.fireAt > 0 ? (performance.now() - a.fireAt) / 1000 : 99;
    if (flash.current) { flash.current.visible = since < 0.12; flash.current.scale.setScalar(0.6 + since * 6); }
  });
  return (
    <group scale={0.9}>
      <mesh ref={wake} raycast={noRay} position={[0, 0.005, -0.55]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.3, 0.6]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <group ref={ship}>
        {/* coque, enfoncée dans l'eau */}
        <mesh position={[0, 0.03, 0]} castShadow material={m.hull}><boxGeometry args={[0.26, 0.12, 0.72]} /></mesh>
        <mesh position={[0, 0.03, 0.42]} rotation-y={Math.PI / 4} castShadow material={m.hull}><boxGeometry args={[0.184, 0.12, 0.184]} /></mesh>
        <mesh position={[0, 0.0, 0.05]} material={m.stripe}><boxGeometry args={[0.265, 0.025, 0.74]} /></mesh>
        <mesh position={[0, 0.095, 0.02]} material={m.deck}><boxGeometry args={[0.24, 0.015, 0.78]} /></mesh>
        {/* superstructure */}
        <mesh position={[0, 0.15, -0.08]} castShadow material={m.cabin}><boxGeometry args={[0.18, 0.1, 0.3]} /></mesh>
        <mesh position={[0, 0.215, -0.16]} castShadow material={m.cabin}><boxGeometry args={[0.14, 0.04, 0.12]} /></mesh>
        {/* cheminées */}
        {[0.06, -0.16].map((z) => (
          <group key={z} position={[0, 0.2, z + 0.04]}>
            <mesh castShadow material={m.funnel}><cylinderGeometry args={[0.04, 0.045, 0.22, 8]} /></mesh>
            <mesh position={[0, 0.12, 0]} material={m.top}><cylinderGeometry args={[0.045, 0.045, 0.04, 8]} /></mesh>
          </group>
        ))}
        <Puffs count={6} origin={[0, 0.36, 0.1]} rise={0.6} spread={0.25} size={0.05} color="#8d8a85" rate={0.5} active={() => true} />
        {/* mâts */}
        <mesh position={[0, 0.35, 0.28]} material={m.wood}><cylinderGeometry args={[0.008, 0.01, 0.5, 4]} /></mesh>
        <mesh position={[0, 0.3, -0.33]} material={m.wood}><cylinderGeometry args={[0.008, 0.01, 0.4, 4]} /></mesh>
        <mesh position={[0, 0.55, 0.28]}><boxGeometry args={[0.1, 0.06, 0.005]} /><meshStandardMaterial color={color} side={THREE.DoubleSide} /></mesh>
        {/* roues à aubes */}
        {[-0.15, 0.15].map((x) => (
          <group key={x} position={[x, 0.07, -0.02]}>
            <mesh rotation-z={Math.PI / 2} material={m.paddle}><cylinderGeometry args={[0.1, 0.1, 0.03, 10, 1, true]} /></mesh>
            <group ref={(g) => { if (g) paddles.current[x < 0 ? 0 : 1] = g; }}>
              {[0, 1, 2, 3].map((i) => <mesh key={i} rotation-x={(i * Math.PI) / 4} material={m.wood}><boxGeometry args={[0.025, 0.19, 0.02]} /></mesh>)}
            </group>
          </group>
        ))}
        {/* canon de proue */}
        <group ref={gun} position={[0, 0.13, 0.3]}>
          <mesh material={m.top}><cylinderGeometry args={[0.035, 0.04, 0.04, 6]} /></mesh>
          <mesh position={[0, 0.01, 0.08]} rotation-x={Math.PI / 2} material={m.top}><cylinderGeometry args={[0.012, 0.014, 0.14, 5]} /></mesh>
          <mesh ref={flash} raycast={noRay} position={[0, 0.01, 0.18]} visible={false}><icosahedronGeometry args={[0.05, 0]} /><meshBasicMaterial color="#ffd35a" /></mesh>
        </group>
      </group>
    </group>
  );
}

/** Drapeau en tissu qui flotte au vent (sommets déformés à chaque image). */
export function ClothFlag({ color, width = 0.26, height = 0.17, speed = 1 }: { color: string; width?: number; height?: number; speed?: number }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height, 8, 3);
    g.translate(width / 2, 0, 0);
    return g;
  }, [width, height]);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array as Float32Array), [geo]);
  const phase = useMemo(() => Math.random() * 10, []);
  useFrame(({ clock }) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const t = clock.elapsedTime * 4 * speed + phase;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const k = x / width;
      pos.setZ(i, Math.sin(t - x * 18) * 0.035 * k);
      pos.setY(i, base[i * 3 + 1] - k * k * 0.02);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return (
    <mesh geometry={geo} castShadow>
      <meshStandardMaterial color={color} side={THREE.DoubleSide} flatShading />
    </mesh>
  );
}

// Compatibilité : anciens noms
export const ArmyModel = TankModel;
export const FleetModel = SteamshipModel;
