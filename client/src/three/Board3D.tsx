import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, QuadraticBezierLine, Line } from '@react-three/drei';
import * as THREE from 'three';
import {
  PROV, PROVINCES, POWER_INFO, provOf,
  POWERS, type Avatar, type GameState, type Order, type OrderResult, type PalaceConfig, type PalaceItem, type PhaseRecord, type Pigeon,
  type Power, type Season, type Unit,
} from '@diplo/shared';
import { ClosedZones, DiplomatAvatar, LocalDiplomatController, PalaceBuilding, Pigeons } from './Diplomats';
import { PalaceRoom } from './PalaceRoom';
import { local } from '../localDiplomat';
import { PALACE_SIZE } from '@diplo/shared';
import { LAND_H, MAP, SEA_H, heightOf, posOf, type Ring } from '../mapGeo';
import { Decor } from './Decor';
import { ArmyModel, FleetModel } from './UnitModels';
import { Weather } from './Weather';

export interface ArrowSpec {
  order: Order;
  power: Power;
  result?: OrderResult;
}

export interface BoardProps {
  state: GameState;
  arrows: ArrowSpec[];
  highlights: string[];
  selected?: string;
  onProvinceClick?: (prov: string) => void;
  onHover?: (prov: string | null) => void;
  anim?: { record: PhaseRecord; key: number } | null;
  onAnimDone?: () => void;
  mode?: 'orders' | 'diplomat';
  cinematic?: boolean;
  avatars?: Avatar[];
  mySid?: string;
  palaces?: Partial<Record<Power, PalaceConfig>>;
  closed?: Partial<Record<Power, boolean>>;
  pigeons?: Pigeon[];
  palaceCounts?: Partial<Record<Power, number>>;
  onPalaceClick?: (p: Power) => void;
  palaceEdit?: { editing: boolean; placing: PalaceItem['kind'] | null; onPlace: (x: number, z: number) => void; onRemove: (i: number) => void };
  onExitPalace?: () => void;
}

const SEASON_LAND: Record<Season, string> = { S: '#a9c98a', F: '#c8b07a', W: '#cfd9d6' };

function shapesOf(polys: Ring[][]): THREE.Shape[] {
  return polys.map((rings) => {
    const shape = new THREE.Shape(rings[0].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const hole of rings.slice(1)) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
    return shape;
  });
}

function extrude(polys: Ring[][], depth: number) {
  const g = new THREE.ExtrudeGeometry(shapesOf(polys), { depth, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

export function Board3D(props: BoardProps) {
  return (
    <Canvas shadows camera={{ position: [7, 28, 21], fov: 45, near: 0.1, far: 400 }} dpr={[1, 2]}>
      <OrbitControls makeDefault target={[7, 0, -3]} maxPolarAngle={props.mode === 'diplomat' ? 1.4 : 1.25}
        minDistance={props.mode === 'diplomat' ? 1.5 : 6} maxDistance={props.mode === 'diplomat' ? 16 : 60} enableDamping
        autoRotate={!!props.cinematic} autoRotateSpeed={0.6} />
      <CameraModes mode={props.mode ?? 'orders'} cinematic={!!props.cinematic} />
      <Inside {...props} />
    </Canvas>
  );
}

/** Remet la vue d'ensemble quand on revient au mode Ordres. */
function CameraModes({ mode, cinematic }: { mode: string; cinematic: boolean }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.Camera; controls: { target: THREE.Vector3; update: () => void } | null };
  useEffect(() => {
    if ((mode === 'orders' || cinematic) && controls) {
      camera.position.set(cinematic ? 2 : 7, cinematic ? 22 : 28, cinematic ? 24 : 21);
      controls.target.set(cinematic ? 4 : 7, 0, -3);
      controls.update();
    }
  }, [mode, cinematic, camera, controls]);
  return null;
}

function Inside(props: BoardProps) {
  const me = props.avatars?.find((a) => a.sid === props.mySid);
  const owner = me && me.place !== 'map' ? (me.place.split(':')[1] as Power) : null;
  if (owner && props.mode === 'diplomat') {
    const cfg = props.palaces?.[owner];
    if (cfg) {
      return (
        <>
          <PalaceRoom owner={owner} config={cfg} avatars={(props.avatars ?? []).filter((a) => a.place === me!.place)} mySid={props.mySid}
            editing={!!props.palaceEdit?.editing} placing={props.palaceEdit?.placing ?? null}
            onPlace={props.palaceEdit?.onPlace ?? (() => {})} onRemove={props.palaceEdit?.onRemove ?? (() => {})} onExit={props.onExitPalace ?? (() => {})} />
          <LocalDiplomatController active bounds={PALACE_SIZE} />
        </>
      );
    }
  }
  return (
    <>
      <color attach="background" args={['#0d1b2a']} />
      <fog attach="fog" args={['#0d1b2a', 45, 110]} />
      <hemisphereLight args={['#dfefff', '#334455', 0.7]} />
      <directionalLight position={[-12, 30, 16]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} />
      <Scene {...props} />
      {props.mode === 'diplomat' && <LocalDiplomatController active />}
    </>
  );
}

function Scene({ state, arrows, highlights, selected, onProvinceClick, onHover, anim, onAnimDone, mode, avatars, mySid, closed, pigeons, palaceCounts, onPalaceClick }: BoardProps) {
  const hl = useMemo(() => new Set(highlights), [highlights]);
  const [hover, setHover] = useState<string | null>(null);
  const shownState = anim ? anim.record.state : state;
  return (
    <group>
      <Water onClick={mode === 'diplomat' ? (x, z) => { local.target = { x, z }; } : undefined} />
      <Neutral onClick={mode === 'diplomat' ? (x, z) => { local.target = { x, z }; } : undefined} />
      {PROVINCES.map((p) => (
        <ProvinceTile
          key={p.id}
          id={p.id}
          state={shownState}
          highlighted={hl.has(p.id)}
          hovered={hover === p.id}
          selected={selected ? provOf(selected) === p.id : false}
          onClick={(id, pt) => {
            if (mode === 'diplomat') local.target = { x: pt.x, z: pt.z };
            else onProvinceClick?.(id);
          }}
          onHover={(on) => { setHover(on ? p.id : null); onHover?.(on ? p.id : null); }}
        />
      ))}
      <Borders />
      <SupplyCenters state={shownState} />
      <Decor season={shownState.season} />
      <Labels small={mode === 'diplomat'} />
      {anim
        ? <AnimatedUnits key={anim.key} record={anim.record} after={state} onDone={onAnimDone} onProvinceClick={onProvinceClick} />
        : <Units units={state.units} dislodged={state.dislodged.map((d) => d.unit)} selected={selected} onProvinceClick={onProvinceClick} />}
      {(anim ? anim.record.orders.map((o) => ({ order: o.order, power: o.power, result: o.result })) : arrows).map((a, i) => <OrderArrow key={i} spec={a} />)}
      <Weather season={shownState.season} />
      {POWERS.map((p) => (
        <PalaceBuilding key={p} power={p} count={palaceCounts?.[p] ?? 0} closed={!!closed?.[p]} onClick={() => onPalaceClick?.(p)} />
      ))}
      <ClosedZones state={shownState} closed={closed ?? {}} />
      {pigeons && <Pigeons pigeons={pigeons} />}
      {(avatars ?? []).filter((a) => a.place === 'map').map((a) => <DiplomatAvatar key={a.sid} a={a} isMe={a.sid === mySid} />)}
    </group>
  );
}

function Water({ onClick }: { onClick?: (x: number, z: number) => void }) {
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.emissiveIntensity = 0.12 + Math.sin(clock.elapsedTime * 0.6) * 0.04;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, 0]} receiveShadow onClick={(e) => { if (onClick) { e.stopPropagation(); onClick(e.point.x, e.point.z); } }}>
      <planeGeometry args={[160, 120]} />
      <meshStandardMaterial ref={ref} color="#1d4e75" emissive="#1d6fa0" emissiveIntensity={0.12} roughness={0.6} />
    </mesh>
  );
}

function Neutral({ onClick }: { onClick?: (x: number, z: number) => void }) {
  const geo = useMemo(() => extrude(MAP.neutral, LAND_H * 0.8), []);
  return (
    <mesh geometry={geo} receiveShadow castShadow onClick={(e) => { if (onClick) { e.stopPropagation(); onClick(e.point.x, e.point.z); } }}>
      <meshStandardMaterial color="#8f8a7c" flatShading roughness={1} />
    </mesh>
  );
}

function ProvinceTile({ id, state, highlighted, hovered, selected, onClick, onHover }: {
  id: string; state: GameState; highlighted: boolean; hovered: boolean; selected: boolean;
  onClick?: (p: string, point: THREE.Vector3) => void; onHover: (on: boolean) => void;
}) {
  const p = PROV[id];
  const sea = p.type === 'sea';
  const geo = useMemo(() => extrude(MAP.provinces[id].polys, sea ? SEA_H : LAND_H), [id, sea]);
  const color = useMemo(() => {
    if (sea) return new THREE.Color(hovered ? '#3a87bd' : '#2a6894');
    const base = new THREE.Color(SEASON_LAND[state.season]);
    const owner = p.sc ? state.centers[id] : undefined;
    const occupant = state.units.find((u) => provOf(u.loc) === id)?.power;
    if (owner) base.lerp(new THREE.Color(POWER_INFO[owner].color), state.season === 'W' ? 0.45 : 0.6);
    else if (occupant) base.lerp(new THREE.Color(POWER_INFO[occupant].color), 0.22);
    if (hovered) base.offsetHSL(0, 0, 0.08);
    return base;
  }, [sea, hovered, state, id, p.sc]);
  const glow = selected ? 0.35 : highlighted ? 0.16 : 0;
  return (
    <mesh
      geometry={geo}
      receiveShadow
      castShadow={!sea}
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onClick?.(id, e.point); }}
      onPointerOver={(e) => { e.stopPropagation(); onHover(true); }}
      onPointerOut={() => onHover(false)}
    >
      <meshStandardMaterial
        color={color}
        flatShading
        roughness={sea ? 0.35 : 0.95}
        metalness={sea ? 0.1 : 0}
        transparent={sea}
        opacity={sea ? 0.82 : 1}
        emissive={highlighted || selected ? '#ffe9a6' : '#000000'}
        emissiveIntensity={glow}
      />
    </mesh>
  );
}

function Borders() {
  const lines = useMemo(() => {
    const out: { pts: [number, number, number][]; sea: boolean }[] = [];
    for (const p of PROVINCES) {
      const h = heightOf(p.id) + 0.004;
      for (const poly of MAP.provinces[p.id].polys) {
        const ring = poly[0];
        out.push({ pts: [...ring, ring[0]].map(([x, y]) => [x, h, -y] as [number, number, number]), sea: p.type === 'sea' });
      }
    }
    return out;
  }, []);
  return (
    <group>
      {lines.map((l, i) => (
        <Line key={i} points={l.pts} color={l.sea ? '#8fc3e6' : '#3d3526'} lineWidth={l.sea ? 0.6 : 1} transparent opacity={l.sea ? 0.5 : 0.7} />
      ))}
    </group>
  );
}

function SupplyCenters({ state }: { state: GameState }) {
  return (
    <group>
      {PROVINCES.filter((p) => p.sc).map((p) => {
        const [x, y, z] = posOf(p.id);
        const owner = state.centers[p.id];
        const col = owner ? POWER_INFO[owner].color : '#f4f1e8';
        return (
          <group key={p.id} position={[x + 0.45, y, z + 0.3]}>
            <mesh position={[0, 0.06, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.2, 0.12, 6]} />
              <meshStandardMaterial color="#d9cfb4" flatShading />
            </mesh>
            <mesh position={[0, 0.35, 0]} castShadow>
              <cylinderGeometry args={[0.018, 0.018, 0.5, 4]} />
              <meshStandardMaterial color="#5b4a35" />
            </mesh>
            <mesh position={[0.11, 0.5, 0]} castShadow>
              <boxGeometry args={[0.22, 0.14, 0.02]} />
              <meshStandardMaterial color={col} flatShading />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function makeLabel(text: string, sea: boolean): THREE.SpriteMaterial {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = `${sea ? 'italic ' : ''}600 34px Georgia, serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  c.width = w; c.height = 48;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = sea ? 'rgba(10,30,50,0.8)' : 'rgba(255,250,235,0.85)';
  ctx.strokeText(text, w / 2, 24);
  ctx.fillStyle = sea ? '#cfe6f7' : '#2b2418';
  ctx.fillText(text, w / 2, 24);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true });
  (m as THREE.SpriteMaterial & { userData: { aspect: number } }).userData = { aspect: w / 48 };
  return m;
}

function Labels({ small }: { small?: boolean }) {
  const k = small ? 0.45 : 1;
  const items = useMemo(() => PROVINCES.map((p) => {
    const mat = makeLabel(p.name, p.type === 'sea');
    const [x, y, z] = posOf(p.id);
    return { id: p.id, mat, pos: [x, y + 0.08, z + 0.55] as [number, number, number], aspect: mat.userData.aspect as number, sea: p.type === 'sea' };
  }), []);
  return (
    <group>
      {items.map((l) => (
        <sprite key={l.id} material={l.mat} position={l.pos} scale={[k * 0.5 * l.aspect * (l.sea ? 1 : 0.8), k * 0.5 * (l.sea ? 1 : 0.8), 1]} renderOrder={5} />
      ))}
    </group>
  );
}

function UnitMesh({ unit, dislodged, selected }: { unit: Unit; dislodged?: boolean; selected?: boolean }) {
  const color = POWER_INFO[unit.power].color;
  return (
    <group>
      {unit.type === 'A' ? <ArmyModel color={color} /> : <FleetModel color={color} />}
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.42, 0.52, 24]} />
          <meshBasicMaterial color="#ffe17a" />
        </mesh>
      )}
      {dislodged && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.42, 0.52, 24]} />
          <meshBasicMaterial color="#ff3b30" />
        </mesh>
      )}
    </group>
  );
}

function Units({ units, dislodged, selected, onProvinceClick }: { units: Unit[]; dislodged: Unit[]; selected?: string; onProvinceClick?: (p: string) => void }) {
  return (
    <group>
      {units.map((u) => (
        <group key={`${u.power}-${u.loc}`} position={posOf(u.loc)} onClick={(e) => { e.stopPropagation(); onProvinceClick?.(provOf(u.loc)); }}>
          <UnitMesh unit={u} selected={selected === u.loc} />
        </group>
      ))}
      {dislodged.map((u) => {
        const [x, y, z] = posOf(u.loc);
        return (
          <group key={`d-${u.loc}`} position={[x + 0.5, y, z - 0.4]} scale={0.8} onClick={(e) => { e.stopPropagation(); onProvinceClick?.(provOf(u.loc)); }}>
            <UnitMesh unit={u} dislodged selected={selected === u.loc} />
          </group>
        );
      })}
    </group>
  );
}

const ANIM_MS = 4200;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Rejoue la résolution d'une phase : déplacements, rebonds, délogements, constructions. */
function AnimatedUnits({ record, onDone, onProvinceClick }: { record: PhaseRecord; after: GameState; onDone?: () => void; onProvinceClick?: (p: string) => void }) {
  const start = useRef<number | null>(null);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const done = useRef(false);

  const items = useMemo(() => {
    const st = record.state;
    const list: { unit: Unit; from: THREE.Vector3; to: THREE.Vector3; kind: 'stay' | 'move' | 'bounce' | 'dislodged' | 'build' | 'disband' }[] = [];
    const v = (loc: string) => new THREE.Vector3(...posOf(loc));
    const base = st.phase === 'R' ? st.dislodged.map((d) => d.unit) : st.units;
    for (const u of base) {
      const o = record.orders.find((x) => 'loc' in x.order && provOf(x.order.loc) === provOf(u.loc) && x.power === u.power);
      const from = v(u.loc);
      if (st.phase === 'R') {
        if (o?.order.type === 'R' && o.result === 'ok') list.push({ unit: u, from, to: v(o.order.to), kind: 'move' });
        else list.push({ unit: u, from, to: from, kind: 'disband' });
        continue;
      }
      if (st.phase === 'A' && o?.order.type === 'D') { list.push({ unit: u, from, to: from, kind: 'disband' }); continue; }
      if (o?.order.type === 'M' && o.result === 'ok') list.push({ unit: u, from, to: v(o.order.to), kind: 'move' });
      else if (o?.order.type === 'M') list.push({ unit: u, from, to: v(o.order.to), kind: o.dislodged ? 'dislodged' : 'bounce' });
      else list.push({ unit: u, from, to: from, kind: o?.dislodged ? 'dislodged' : 'stay' });
    }
    if (st.phase === 'R') for (const u of st.units) list.push({ unit: u, from: v(u.loc), to: v(u.loc), kind: 'stay' });
    if (st.phase === 'A') for (const o of record.orders) {
      if (o.order.type === 'B' && o.result === 'ok') {
        const u: Unit = { type: o.order.unit, power: o.power, loc: o.order.loc };
        list.push({ unit: u, from: v(u.loc), to: v(u.loc), kind: 'build' });
      }
    }
    return list;
  }, [record]);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime * 1000;
    if (start.current === null) start.current = now;
    const t = Math.min(1, (now - start.current) / ANIM_MS);
    items.forEach((it, i) => {
      const g = refs.current[i];
      if (!g) return;
      const m = Math.min(1, Math.max(0, (t - 0.15) / 0.5)); // phase de déplacement
      const lift = Math.sin(m * Math.PI) * 0.6;
      g.scale.setScalar(1);
      g.rotation.set(0, 0, 0);
      if (it.kind === 'move') {
        g.position.lerpVectors(it.from, it.to, ease(m));
        g.position.y += lift;
      } else if (it.kind === 'bounce' || (it.kind === 'dislodged' && !it.from.equals(it.to))) {
        const k = m < 0.5 ? ease(m * 2) * 0.42 : ease((1 - m) * 2) * 0.42;
        g.position.lerpVectors(it.from, it.to, k);
        g.position.y += lift * 0.4;
      } else g.position.copy(it.from);
      if (it.kind === 'dislodged' && t > 0.65) {
        const d = (t - 0.65) / 0.35;
        g.position.x += Math.sin(d * 50) * 0.06 * (1 - d);
        g.rotation.z = d * 0.9;
        g.position.y -= d * 0.25;
      }
      if (it.kind === 'disband') {
        const d = Math.max(0, (t - 0.2) / 0.6);
        g.scale.setScalar(Math.max(0.001, 1 - d));
        g.position.y -= d * 0.3;
      }
      if (it.kind === 'build') g.scale.setScalar(Math.max(0.001, ease(Math.min(1, Math.max(0, (t - 0.2) / 0.5)))));
    });
    if (t >= 1 && !done.current) { done.current = true; onDone?.(); }
  });

  return (
    <group>
      {items.map((it, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g; }} position={it.from} onClick={(e) => { e.stopPropagation(); onProvinceClick?.(provOf(it.unit.loc)); }}>
          <UnitMesh unit={it.unit} dislodged={it.kind === 'dislodged'} />
        </group>
      ))}
    </group>
  );
}

function OrderArrow({ spec }: { spec: ArrowSpec }) {
  const { order, power, result } = spec;
  const color = POWER_INFO[power].color;
  const failed = result && result !== 'ok';
  const lift = 0.45;
  if (order.type === 'M' || order.type === 'R') {
    const a = new THREE.Vector3(...posOf(order.loc)).setY(LAND_H + lift);
    const b = new THREE.Vector3(...posOf(order.to)).setY(LAND_H + lift);
    const mid = a.clone().lerp(b, 0.5).setY(LAND_H + lift + a.distanceTo(b) * 0.25);
    const end = b.clone().lerp(mid, 0.18);
    return (
      <group>
        <QuadraticBezierLine start={a} end={end} mid={mid} color={failed ? '#ff5a4e' : color} lineWidth={3.2} dashed={order.type === 'M' && !!order.viaConvoy} dashSize={0.2} gapSize={0.12} />
        <ArrowHead from={mid} to={end} color={failed ? '#ff5a4e' : color} />
        {failed && <Cross at={end} />}
      </group>
    );
  }
  if (order.type === 'S') {
    const a = new THREE.Vector3(...posOf(order.loc)).setY(LAND_H + lift);
    const from = new THREE.Vector3(...posOf(order.target)).setY(LAND_H + lift);
    const b = order.to ? from.clone().lerp(new THREE.Vector3(...posOf(order.to)).setY(LAND_H + lift), 0.6) : from;
    const mid = a.clone().lerp(b, 0.5).setY(LAND_H + lift + 0.5);
    return (
      <group>
        <QuadraticBezierLine start={a} end={b} mid={mid} color={failed ? '#ff5a4e' : color} lineWidth={2} dashed dashSize={0.15} gapSize={0.1} />
        <mesh position={b}>
          <torusGeometry args={[0.14, 0.035, 6, 12]} />
          <meshBasicMaterial color={failed ? '#ff5a4e' : color} />
        </mesh>
      </group>
    );
  }
  if (order.type === 'C') {
    const a = new THREE.Vector3(...posOf(order.loc)).setY(SEA_H + 0.3);
    const f = new THREE.Vector3(...posOf(order.from)).setY(LAND_H + 0.3);
    const t = new THREE.Vector3(...posOf(order.to)).setY(LAND_H + 0.3);
    return (
      <group>
        <Line points={[f, a, t]} color={failed ? '#ff5a4e' : color} lineWidth={1.6} dashed dashSize={0.06} gapSize={0.1} />
      </group>
    );
  }
  if (order.type === 'H') {
    const [x, y, z] = posOf(order.loc);
    return (
      <mesh position={[x, y + 0.03, z]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.5, 0.58, 6]} />
        <meshBasicMaterial color={color} />
      </mesh>
    );
  }
  if (order.type === 'B') {
    const [x, y, z] = posOf(order.loc);
    return (
      <group position={[x, y, z]}>
        <mesh position={[0, 0.4, 0]}>
          <octahedronGeometry args={[0.2, 0]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} transparent opacity={0.8} />
        </mesh>
        {order.unit === 'A' ? <group scale={0.6} position={[0, 0.0, 0]}><ArmyModel color={color} ghost /></group> : <group scale={0.6}><FleetModel color={color} ghost /></group>}
      </group>
    );
  }
  if (order.type === 'D') {
    const [x, y, z] = posOf(order.loc);
    return <Cross at={new THREE.Vector3(x, y + 0.6, z)} />;
  }
  return null;
}

function ArrowHead({ from, to, color }: { from: THREE.Vector3; to: THREE.Vector3; color: string }) {
  const q = useMemo(() => {
    const dir = to.clone().sub(from).normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }, [from, to]);
  return (
    <mesh position={to} quaternion={q}>
      <coneGeometry args={[0.16, 0.38, 6]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

function Cross({ at }: { at: THREE.Vector3 }) {
  return (
    <group position={at}>
      <mesh rotation-z={Math.PI / 4}><boxGeometry args={[0.42, 0.08, 0.08]} /><meshBasicMaterial color="#ff3b30" /></mesh>
      <mesh rotation-z={-Math.PI / 4}><boxGeometry args={[0.42, 0.08, 0.08]} /><meshBasicMaterial color="#ff3b30" /></mesh>
    </group>
  );
}
