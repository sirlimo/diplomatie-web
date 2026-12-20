import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls, QuadraticBezierLine, Line } from '@react-three/drei';
import * as THREE from 'three';
import {
  ARMY_ADJ, FLEET_ADJ, HOME_CENTERS, PROV, PROVINCES, POWER_INFO, provOf,
  POWERS, type Avatar, type GameState, type Order, type OrderResult, type PalaceConfig, type PalaceItem, type PhaseRecord, type Pigeon,
  type Power, type PuppetCfg, type Season, type Unit,
} from '@diplo/shared';
import { defaultPuppet } from '../carton/puppet';
import { ClosedZones, DiplomatAvatar, LocalDiplomatController, PalaceBuilding, Pigeons } from './Diplomats';
import { PalaceRoom } from './PalaceRoom';
import { local } from '../localDiplomat';
import { RELIEF_DIPLO, RELIEF_ORDERS, fleetPos, geoXZ, provinceAt, layoutOf, setReliefScale, surfaceAt, terrainH, textEm, type LabelSpot } from '@diplo/shared';
import { ReliefK, drapedRing, reliefGeometry } from './terrain';
import { MAP, SEA_H, posOf, type Ring } from '../mapGeo';
import { Decor } from './Decor';
import { ArmyModel, ClothFlag, FleetModel, SteamshipModel, TankModel, idleAnim, type UnitAnim } from './UnitModels';
import { Weather } from './Weather';
import { buildScenes, pressMs, type PressOpts, type SeqScene } from './sequence';

export interface ArrowSpec {
  order: Order;
  power: Power;
  result?: OrderResult;
  unitType?: 'A' | 'F';
  /** Aperçu (survol) : flèche dessinée en pointillés clairs. */
  preview?: boolean;
}

export interface BoardProps {
  state: GameState;
  /** Clic droit sur un territoire (soutien rapide). */
  onProvinceRightClick?: (prov: string) => void;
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
  /** Mise en avant : les cases hors de `highlights` (et de la sélection) sont grisées. */
  focus?: boolean;
  /** Scène en cours de la résolution en séquence (sous-titre), null à la fin. */
  onAnimScene?: (s: { i: number; n: number; scene: SeqScene; turn: number | null } | null) => void;
  /** Unités (emplacements) qui attendent encore un ordre : halo animé. */
  pending?: string[];
  /** Personnage en carton de chaque puissance. */
  puppets?: (p: Power) => PuppetCfg;
  /** Conférence de presse après chaque scène de la résolution. */
  press?: PressOpts;
  /** Conférence de presse : la prise de parole continue-t-elle (orateur pas fini) ? */
  pressHold?: (scene: number, turn: number, powers: Power[]) => boolean;
  /** Fenêtre affichée au-dessus d'une unité (menu d'ordres). */
  unitMenu?: { loc: string; type: 'A' | 'F'; node: React.ReactNode };
}

// terres neutres couleur parchemin, pour que les couleurs des puissances ressortent
const SEASON_LAND: Record<Season, string> = { S: '#d8cca2', F: '#cdb27a', W: '#e2e6e4' };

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
  const me = props.avatars?.find((a) => a.sid === props.mySid);
  const diplo = props.mode === 'diplomat';
  const inPalace = !!me && me.place !== 'map' && diplo;
  const locked = !diplo && !props.cinematic;
  return (
    <Canvas shadows camera={{ position: [8, 38, 13], fov: 45, near: 0.1, far: 400 }} dpr={[1, 2]}>
      <OrbitControls makeDefault target={[8, 0, -1]} maxPolarAngle={diplo ? 1.4 : 1.25}
        // vue Ordres : orientation verrouillée (nord en haut), on ne fait que glisser et zoomer
        enableRotate={!locked} screenSpacePanning={false}
        mouseButtons={locked ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
        minDistance={diplo ? 0.3 : 8} maxDistance={inPalace ? 14 : 60} enableDamping
        zoomToCursor={locked} autoRotate={!!props.cinematic} autoRotateSpeed={0.6} />
      <CameraModes mode={props.mode ?? 'orders'} cinematic={!!props.cinematic} />
      <Inside {...props} />
    </Canvas>
  );
}

/** Remet la vue d'ensemble (Europe vue d'en haut, nord en haut) quand on revient au mode Ordres. */
function CameraModes({ mode, cinematic }: { mode: string; cinematic: boolean }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.Camera; controls: { target: THREE.Vector3; update: () => void } | null };
  useEffect(() => {
    if ((mode === 'orders' || cinematic) && controls) {
      if (cinematic) { camera.position.set(2, 22, 24); controls.target.set(4, 0, -3); }
      else { camera.position.set(8, 38, 13); controls.target.set(8, 0, -1); }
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
            onPlace={props.palaceEdit?.onPlace ?? (() => {})} onRemove={props.palaceEdit?.onRemove ?? (() => {})} onExit={props.onExitPalace ?? (() => {})}
            puppets={props.puppets ?? ((p) => defaultPuppet(p))} />
        </>
      );
    }
  }
  const reliefK = props.mode === 'diplomat' ? RELIEF_DIPLO : RELIEF_ORDERS;
  setReliefScale(reliefK);
  return (
    <>
      <color attach="background" args={['#0d1b2a']} />
      <fog attach="fog" args={['#0d1b2a', 45, 110]} />
      <hemisphereLight args={['#dfefff', '#334455', 0.55]} />
      <directionalLight position={[-22, 20, 12]} intensity={1.9} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}
        shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} />
      <ReliefK.Provider value={reliefK}>
        <Scene {...props} />
      </ReliefK.Provider>
      {props.mode === 'diplomat' && <LocalDiplomatController active />}
    </>
  );
}

function Scene({ state, arrows, highlights, selected, focus, unitMenu, pending, cinematic, onAnimScene, puppets, press, pressHold, onProvinceClick, onProvinceRightClick, onHover, anim, onAnimDone, mode, avatars, mySid, closed, pigeons, palaceCounts, onPalaceClick }: BoardProps) {
  const hl = useMemo(() => new Set(highlights), [highlights]);
  const [seq, setSeq] = useState<{ key: number; i: number; scenes: SeqScene[] } | null>(null);
  const pendingSet = useMemo(() => (mode === 'diplomat' ? undefined : new Set(pending ?? [])), [pending, mode]);
  const [hover, setHover] = useState<string | null>(null);
  const shownState = anim ? anim.record.state : state;
  return (
    <group>
      <Water />
      <Neutral />
      {PROVINCES.map((p) => (
        <ProvinceTile
          key={p.id}
          id={p.id}
          state={shownState}
          highlighted={hl.has(p.id)}
          dimmed={!!focus && !hl.has(p.id) && !(selected && provOf(selected) === p.id)}
          hovered={hover === p.id}
          selected={selected ? provOf(selected) === p.id : false}
          onClick={(id) => { if (mode !== 'diplomat') onProvinceClick?.(id); }}
          onRightClick={(id) => { if (mode !== 'diplomat') onProvinceRightClick?.(id); }}
          onHover={(on) => { setHover(on ? p.id : null); onHover?.(on ? p.id : null); }}
        />
      ))}
      <Borders />
      <Canals />
      <SupplyCenters state={shownState} markers={mode !== 'diplomat'} />
      <Decor season={shownState.season} sparse={mode !== 'diplomat'} />
      {mode === 'diplomat' ? <Labels small /> : <MapLabels />}
      <UnitScale.Provider value={mode === 'diplomat' ? 0.42 : 1.15}>
      {anim
        ? <AnimatedUnits key={anim.key} record={anim.record} after={state} onDone={onAnimDone} onProvinceClick={onProvinceClick}
            sequence={!cinematic} press={press} hold={pressHold} onScene={(i, sc, turn) => { setSeq({ key: anim.key, i, scenes: sc }); onAnimScene?.(sc[i] ? { i, n: sc.length, scene: sc[i], turn } : null); }} />
        : <Units state={state} units={state.units} dislodged={state.dislodged.map((d) => d.unit)} selected={selected} pending={pendingSet} onProvinceClick={onProvinceClick} />}
      </UnitScale.Provider>
      {(anim
        ? (seq && seq.key === anim.key && !cinematic ? seq.scenes[seq.i]?.orders ?? [] : cinematic ? anim.record.orders : [])
          .map((o) => ({ order: o.order, power: o.power, result: o.result, unitType: o.unitType }))
        : arrows).map((a, i) => <OrderArrow key={i} spec={a} />)}
      {unitMenu && unitMenu.node && mode !== 'diplomat' && !anim && (() => {
        const [x, y, z] = unitPos(unitMenu.type, unitMenu.loc);
        return (
          <Html position={[x, y + 0.9, z]} center zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
            <div className="unit-menu-anchor">{unitMenu.node}</div>
          </Html>
        );
      })()}
      <Weather key={shownState.season} season={shownState.season} />
      {mode === 'diplomat' && POWERS.map((p) => (
        <PalaceBuilding key={p} power={p} count={palaceCounts?.[p] ?? 0} closed={!!closed?.[p]} onClick={() => onPalaceClick?.(p)} />
      ))}
      <ClosedZones state={shownState} closed={closed ?? {}} />
      {pigeons && <Pigeons pigeons={pigeons} />}
      {(avatars ?? []).filter((a) => a.place === 'map').map((a) => <DiplomatAvatar key={a.sid} a={a} isMe={a.sid === mySid} puppet={puppets?.(a.power)} />)}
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
  const k = useContext(ReliefK);
  const geo = useMemo(() => reliefGeometry('neutral', MAP.neutral), [k]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} receiveShadow castShadow onClick={(e) => { if (onClick) { e.stopPropagation(); onClick(e.point.x, e.point.z); } }}>
      <meshStandardMaterial color="#8f8a7c" flatShading roughness={1} side={THREE.DoubleSide} />
    </mesh>
  );
}

function ProvinceTile({ id, state, highlighted, dimmed, hovered, selected, onClick, onRightClick, onHover }: {
  id: string; state: GameState; highlighted: boolean; dimmed?: boolean; hovered: boolean; selected: boolean;
  onClick?: (p: string, point: THREE.Vector3) => void; onRightClick?: (p: string) => void; onHover: (on: boolean) => void;
}) {
  const p = PROV[id];
  const sea = p.type === 'sea';
  const k = useContext(ReliefK);
  const geo = useMemo(() => (sea ? extrude(MAP.provinces[id].polys, SEA_H) : reliefGeometry(id, MAP.provinces[id].polys)), [id, sea, k]);
  useEffect(() => () => geo.dispose(), [geo]);
  const color = useMemo(() => {
    if (sea) {
      const c = new THREE.Color(hovered && !dimmed ? '#3a87bd' : '#2a6894');
      return dimmed ? c.lerp(new THREE.Color('#1c2a36'), 0.6) : c;
    }
    const base = new THREE.Color(SEASON_LAND[state.season]);
    const owner = p.sc ? state.centers[id] : undefined;
    const occupant = state.units.find((u) => provOf(u.loc) === id)?.power;
    if (owner) base.copy(new THREE.Color(POWER_INFO[owner].color));
    else if (occupant) base.lerp(new THREE.Color(POWER_INFO[occupant].color), 0.3);
    if (dimmed) return base.lerp(new THREE.Color('#5d6066'), 0.75).multiplyScalar(0.62);
    if (hovered) base.offsetHSL(0, 0, 0.08);
    return base;
  }, [sea, hovered, state, id, p.sc, dimmed]);
  const glow = selected ? 0.35 : highlighted ? 0.16 : 0;
  // couleur vive des puissances : un peu d'émission pour qu'elle ne soit pas ternie par l'éclairage
  const owner = !sea && p.sc ? state.centers[id] : undefined;
  const ownGlow = owner && !dimmed ? POWER_INFO[owner].color : null;
  return (
    <mesh
      geometry={geo}
      receiveShadow
      castShadow={!sea}
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onClick?.(id, e.point); }}
      onContextMenu={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); e.nativeEvent.preventDefault(); onRightClick?.(id); }}
      onPointerOver={(e) => { e.stopPropagation(); onHover(true); document.body.style.cursor = highlighted ? 'pointer' : ''; }}
      onPointerOut={() => { onHover(false); document.body.style.cursor = ''; }}
    >
      <meshStandardMaterial
        color={color}
        flatShading
        roughness={sea ? 0.35 : 0.95}
        metalness={sea ? 0.1 : 0}
        transparent={sea}
        opacity={sea ? 0.82 : 1}
        side={sea ? THREE.FrontSide : THREE.DoubleSide}
        emissive={selected ? '#ffe9a6' : highlighted ? (hovered ? '#fff3b0' : '#ffe9a6') : ownGlow ?? '#000000'}
        emissiveIntensity={highlighted && hovered ? 0.4 : glow || (ownGlow ? 0.28 : 0)}
      />
    </mesh>
  );
}

// Canaux navigables : Kiel (baie d'Héligoland ↔ Baltique) et Bosphore–Dardanelles (mer Noire ↔ mer Égée)
const CANALS: [number, number][][] = [
  [[8.7, 53.85], [9.15, 53.92], [9.5, 54.1], [9.8, 54.3], [10.15, 54.38], [10.4, 54.5]],
  [[29.2, 41.3], [29.05, 41.1], [28.98, 41.0], [28.5, 40.8], [27.5, 40.6], [26.7, 40.4], [26.3, 40.1], [26.0, 39.95]],
];

function Canals() {
  const k = useContext(ReliefK);
  const geo = useMemo(() => {
    const pos: number[] = [], idx: number[] = [];
    const W = 0.065;
    for (const line of CANALS) {
      const curve = new THREE.CatmullRomCurve3(line.map(([lo, la]) => { const [x, z] = geoXZ(lo, la); return new THREE.Vector3(x, 0, z); }));
      const pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 0.05));
      const base = pos.length / 3;
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
        const nx = (-dz / l) * W, nz = (dx / l) * W;
        const y = Math.max(surfaceAt(p.x + nx, p.z + nz), surfaceAt(p.x - nx, p.z - nz), surfaceAt(p.x, p.z)) + 0.007;
        pos.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz);
        if (i) { const q = base + i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [k]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} raycast={noRay} renderOrder={2}>
      <meshStandardMaterial color="#2a6894" emissive="#1d6fa0" emissiveIntensity={0.25} roughness={0.35} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/** Frontières bien marquées : traits sombres et épais entre territoires terrestres, traits clairs en mer. */
function Borders() {
  const k = useContext(ReliefK);
  const lines = useMemo(() => {
    const out: { pts: [number, number, number][]; sea: boolean }[] = [];
    for (const p of PROVINCES) {
      const sea = p.type === 'sea';
      for (const poly of MAP.provinces[p.id].polys) {
        for (const ring of poly) out.push({ pts: drapedRing(ring, sea ? 0.006 : 0.008, sea), sea });
      }
    }
    return out;
  }, [k]);
  return (
    <group>
      {lines.map((l, i) => (
        <Line key={i} points={l.pts} color={l.sea ? '#d8ecfa' : '#17130d'} lineWidth={l.sea ? 1.3 : 2.4} transparent opacity={l.sea ? 0.55 : 0.9} />
      ))}
    </group>
  );
}

/** Mât et drapeau d'un centre : le drapeau flotte, s'abaisse puis remonte aux couleurs du nouveau propriétaire. */
function CenterFlag({ prov, owner }: { prov: string; owner?: Power }) {
  const [shown, setShown] = useState<Power | undefined>(owner);
  const cloth = useRef<THREE.Group>(null);
  const phase = useRef<{ t0: number; next?: Power } | null>(null);
  useEffect(() => {
    if (owner !== shown) phase.current = { t0: performance.now(), next: owner };
  }, [owner, shown]);
  useFrame(() => {
    if (!cloth.current) return;
    const top = 0.62, bottom = 0.16;
    const p = phase.current;
    if (!p) { cloth.current.position.y = top; return; }
    const t = (performance.now() - p.t0) / 1000;
    if (t < 0.7) cloth.current.position.y = top - (top - bottom) * (t / 0.7);
    else {
      if (shown !== p.next) setShown(p.next);
      const k = Math.min(1, (t - 0.7) / 1.0);
      cloth.current.position.y = bottom + (top - bottom) * (1 - (1 - k) ** 2);
      if (k >= 1) phase.current = null;
    }
  });
  const [x, z] = layoutOf(prov).flag;
  return (
    <group position={[x, surfaceAt(x, z), z]} scale={0.42}>
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.2, 0.12, 6]} />
        <meshStandardMaterial color="#d9cfb4" flatShading />
      </mesh>
      <mesh position={[0, 0.4, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.018, 0.62, 5]} />
        <meshStandardMaterial color="#5b4a35" />
      </mesh>
      <mesh position={[0, 0.72, 0]}><icosahedronGeometry args={[0.025, 0]} /><meshStandardMaterial color="#e0b43c" /></mesh>
      <group ref={cloth} position={[0, 0.62, 0]}>
        <ClothFlag color={shown ? POWER_INFO[shown].color : '#f4f1e8'} />
      </group>
    </group>
  );
}

const HOME_SC = new Set(Object.values(HOME_CENTERS).flat());
const markerGeo = (square: boolean, r: number) => square
  ? new THREE.BoxGeometry(r * 1.8, 0.04, r * 1.8)
  : new THREE.CylinderGeometry(r, r, 0.04, 32);
const MARKER_GEO = {
  square: { out: markerGeo(true, 0.3), in: markerGeo(true, 0.21) },
  round: { out: markerGeo(false, 0.3), in: markerGeo(false, 0.21) },
};

/** Vue Ordres : un carré marque les centres de départ, un rond les autres, aux couleurs du propriétaire (crème si neutre),
 *  avec un épais contour noir. */
function CenterMarker({ prov, owner }: { prov: string; owner?: Power }) {
  const g = useRef<THREE.Group>(null);
  const changed = useRef(0);
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } changed.current = performance.now(); }, [owner]);
  useFrame(() => {
    if (!g.current) return;
    const t = (performance.now() - changed.current) / 1000;
    g.current.scale.setScalar(t < 0.8 ? 1 + Math.sin((t / 0.8) * Math.PI) * 0.6 : 1);
  });
  const [x, z] = layoutOf(prov).flag;
  const color = owner ? POWER_INFO[owner].color : '#f6efdc';
  const geo = HOME_SC.has(prov) ? MARKER_GEO.square : MARKER_GEO.round;
  return (
    <group ref={g} position={[x, surfaceAt(x, z) + 0.01, z]}>
      <mesh geometry={geo.out} position={[0, 0.02, 0]} raycast={noRay}>
        <meshBasicMaterial color="#0d0a06" />
      </mesh>
      <mesh geometry={geo.in} position={[0, 0.045, 0]} raycast={noRay}>
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}

function SupplyCenters({ state, markers }: { state: GameState; markers?: boolean }) {
  return (
    <group>
      {PROVINCES.filter((p) => p.sc).map((p) => markers
        ? <CenterMarker key={p.id} prov={p.id} owner={state.centers[p.id]} />
        : <CenterFlag key={p.id} prov={p.id} owner={state.centers[p.id]} />)}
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
  const k = small ? 0.28 : 1;
  const rk = useContext(ReliefK);
  const items = useMemo(() => PROVINCES.map((p) => {
    const mat = makeLabel(p.name, p.type === 'sea');
    const { x, z } = layoutOf(p.id).label;
    return { id: p.id, mat, pos: [x, surfaceAt(x, z) + 0.08, z] as [number, number, number], aspect: mat.userData.aspect as number, sea: p.type === 'sea' };
  }), [rk]);
  return (
    <group>
      {items.map((l) => (
        <sprite key={l.id} material={l.mat} position={l.pos} scale={[k * 0.5 * l.aspect * (l.sea ? 1 : 0.8), k * 0.5 * (l.sea ? 1 : 0.8), 1]} renderOrder={5} />
      ))}
    </group>
  );
}

/** Texture d'un nom façon carte ancienne : capitales espacées à l'encre brune pour la terre,
 *  italique bleu nuit pour les mers. Rendu à plat sur la carte. */
const noRay = () => null;

function makeMapLabel(spot: LabelSpot, sea: boolean): { tex: THREE.CanvasTexture; w: number; h: number } {
  const PX = 96; // pixels par em
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = sea ? `italic 500 ${PX}px Georgia, 'Times New Roman', serif` : `700 ${PX}px Cinzel, Georgia, serif`;
  const spacing = (sea ? 0.06 : 0.14) * PX;
  ctx.font = font;
  const lineW = (t: string) => [...t].reduce((w, ch) => w + ctx.measureText(ch).width + spacing, -spacing);
  const pad = PX * 0.25;
  const lh = PX * 1.05;
  const w = Math.ceil(Math.max(...spot.lines.map(lineW)) + pad * 2);
  const h = Math.ceil(lh * spot.lines.length + pad * 2);
  c.width = w; c.height = h;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  spot.lines.forEach((line, i) => {
    let x = (w - lineW(line)) / 2;
    const y = pad + lh * (i + 0.5) + PX * 0.04;
    for (const ch of line) {
      ctx.lineWidth = PX * 0.2;
      ctx.strokeStyle = sea ? 'rgba(6,20,38,0.8)' : 'rgba(255,248,228,0.88)';
      ctx.strokeText(ch, x, y);
      ctx.fillStyle = sea ? '#eef6fb' : '#1c1006';
      ctx.fillText(ch, x, y);
      x += ctx.measureText(ch).width + spacing;
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, w: w / PX, h: h / PX };
}

/** Noms posés à plat sur la carte des ordres, inclinés selon la forme de chaque territoire. */
/** Abréviations (3 lettres) affichées quand on est très dézoomé. */
const ABBR_FIX: Record<string, string> = { naf: 'AFN', nao: 'ATN', mao: 'ATM', lvp: 'LVP', nth: 'MNO', nwg: 'MNV', tys: 'TYH' };
const ABBR_STOP = new Set(['mer', 'golfe', 'baie', 'de', 'du', 'des', 'la', 'le']);
function abbrOf(id: string, name: string): string {
  if (ABBR_FIX[id]) return ABBR_FIX[id];
  const words = name.split(/[\s-]+/).map((w) => w.replace(/^d['’]/i, '')).filter((w) => w && !ABBR_STOP.has(w.toLowerCase()));
  return (words.length >= 2 ? words[0][0] + words[1].slice(0, 2) : words[0].slice(0, 3)).toUpperCase();
}
/** Hauteur de caméra au-delà de laquelle on passe aux abréviations. */
const ABBR_Y = 46;

/** Plus grand agrandissement pour lequel le nom reste entièrement dans sa case. */
function fitScale(id: string, spot: LabelSpot, w: number, h: number): number {
  const c = Math.cos(spot.angle), s = Math.sin(spot.angle);
  const fits = (k: number) => {
    // le texte occupe ~85 % du rectangle (marges et halo)
    const W = w * k * 0.85, H = h * k * 0.7;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 2; j++) {
      const u = (i / 6 - 0.5) * W, v = (j / 2 - 0.5) * H;
      if (provinceAt(spot.x + u * c + v * s, spot.z - u * s + v * c) !== id) return false;
    }
    return true;
  };
  if (!fits(1)) return 0.999;
  let lo = 1, hi = 3;
  for (let n = 0; n < 8; n++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
  return lo;
}

/** Hauteur d'un nom posé à plat : au-dessus du plus haut point du sol qu'il recouvre. */
function labelY(spot: LabelSpot, w: number, h: number): number {
  const c = Math.cos(spot.angle), s = Math.sin(spot.angle);
  let top = 0;
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
    const u = (i / 4) * w, v = (j / 2) * h;
    top = Math.max(top, surfaceAt(spot.x + u * c + v * s, spot.z - u * s + v * c));
  }
  return top + 0.025;
}

function MapLabels() {
  const rk = useContext(ReliefK);
  const [fontsReady, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.all([document.fonts.load('700 96px Cinzel'), document.fonts.load('italic 500 96px Georgia')])
      .catch(() => null)
      .finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  const items = useMemo(() => {
    if (!fontsReady) return [];
    return PROVINCES.map((p) => {
      const sea = p.type === 'sea';
      const spot = layoutOf(p.id).label;
      const { tex, w, h } = makeMapLabel(spot, sea);
      // la place réservée suppose une largeur estimée : on ajuste la police réelle à cette largeur
      const est = Math.max(...spot.lines.map((l) => textEm(l, sea))) + 0.5;
      const k = spot.size * Math.min(1, est / w);
      // abréviation : même place, taille bornée par la largeur du nom complet
      const ab = abbrOf(p.id, p.name);
      const short = makeMapLabel({ ...spot, lines: [ab] }, sea);
      const fullW = (est - 0.5) * spot.size;
      const ka = Math.min(0.62, Math.max(0.3, fullW / textEm(ab, sea))) ;
      return { id: p.id, tex, w: w * k, h: h * k, spot, y: labelY(spot, w * k * 1.8, h * k * 1.8), fit: fitScale(p.id, spot, w * k, h * k), short: { tex: short.tex, w: short.w * ka, h: short.h * ka } };
    });
  }, [fontsReady, rk]);
  useEffect(() => () => items.forEach((i) => { i.tex.dispose(); i.short.tex.dispose(); }), [items]);
  // de loin, les noms grossissent un peu pour rester lisibles, puis passent aux abréviations
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const abbrRefs = useRef<(THREE.Mesh | null)[]>([]);
  const lastK = useRef(0);
  useFrame(({ camera }) => {
    const far = camera.position.y > ABBR_Y;
    const k = Math.min(1.8, Math.max(1, camera.position.y / 26) ** 0.95);
    const ka = far ? Math.min(1.5, camera.position.y / ABBR_Y) : Math.min(1.2, k);
    if (Math.abs(k - lastK.current) < 0.01 && lastK.current) return;
    lastK.current = k;
    // chaque nom passe à son abréviation dès qu'il déborderait de sa case
    items.forEach((it, i) => {
      const full = !far && k <= it.fit;
      const m = refs.current[i], a = abbrRefs.current[i];
      if (m) { m.visible = full; m.scale.setScalar(k); }
      if (a) { a.visible = !full; a.scale.setScalar(ka); }
    });
  });
  return (
    <group>
      <group>
        {items.map((l, i) => (
          <mesh key={l.id} ref={(m) => { refs.current[i] = m; lastK.current = 0; }} position={[l.spot.x, l.y, l.spot.z]} rotation={[-Math.PI / 2, 0, l.spot.angle]} renderOrder={4} raycast={noRay}>
            <planeGeometry args={[l.w, l.h]} />
            <meshBasicMaterial map={l.tex} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group>
        {items.map((l, i) => (
          <mesh key={l.id} ref={(m) => { abbrRefs.current[i] = m; lastK.current = 0; }} visible={false} position={[l.spot.x, l.y + 0.01, l.spot.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4} raycast={noRay}>
            <planeGeometry args={[l.short.w, l.short.h]} />
            <meshBasicMaterial map={l.short.tex} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Taille des pions : plus gros dans la vue Ordres, pour bien les voir de haut. */
const UnitScale = createContext(1);

/** Position d'une unité : les flottes restent dans leur case, au bord de l'eau pour une côte. */
export function unitPos(type: 'A' | 'F', loc: string): [number, number, number] {
  if (type === 'F' && loc.includes('/')) return fleetPos(loc);
  const prov = provOf(loc);
  const [x, z] = layoutOf(prov).unit;
  return [x, surfaceAt(x, z), z];
}
/** Point d'ancrage d'un territoire pour les flèches (emplacement du pion). */
const anchor = (loc: string): [number, number, number] => (loc.includes('/') ? fleetPos(loc) : unitPos('A', loc));

function UnitMesh({ unit, dislodged, selected, anim }: { unit: Unit; dislodged?: boolean; selected?: boolean; anim?: React.MutableRefObject<UnitAnim> }) {
  const color = POWER_INFO[unit.power].color;
  const k = useContext(UnitScale);
  return (
    <group scale={k}>
      {unit.type === 'A' ? <TankModel color={color} anim={anim} /> : <SteamshipModel color={color} anim={anim} />}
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

/** Orientation de repos : les chars regardent vers le sud, les navires suivent la côte. */
/** Orientation de repos : face à l'ennemi le plus proche parmi les cases que l'unité peut atteindre
 *  (unité ennemie d'abord, sinon territoire tenu par une autre puissance), sinon pose par défaut. */
const zoneOwnerOf = (state: GameState, prov: string): Power | undefined => {
  const home = (Object.keys(HOME_CENTERS) as Power[]).find((p) => HOME_CENTERS[p].includes(prov));
  return home && state.centers[prov] === undefined ? home : undefined;
};
function restYaw(u: Unit, state?: GameState): number {
  if (state) {
    const [x, , z] = unitPos(u.type, u.loc);
    const reach = [...(u.type === 'A' ? ARMY_ADJ.get(provOf(u.loc)) ?? [] : [...(FLEET_ADJ.get(u.loc) ?? [])].map(provOf))];
    const enemyUnits = reach.map((p) => state.units.find((v) => provOf(v.loc) === p && v.power !== u.power)).filter(Boolean) as Unit[];
    const yawTo = (tx: number, tz: number) => Math.atan2(tx - x, tz - z);
    const nearest = (pts: [number, number][]) => pts.sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0];
    if (enemyUnits.length) { const t = nearest(enemyUnits.map((v) => { const q = unitPos(v.type, v.loc); return [q[0], q[2]]; })); return yawTo(t[0], t[1]); }
    const hostile = reach.filter((p) => { const o = state.centers[p] ?? zoneOwnerOf(state, p); return o && o !== u.power; });
    if (hostile.length) { const t = nearest(hostile.map((p) => { const q = anchor(p); return [q[0], q[2]]; })); return yawTo(t[0], t[1]); }
  }
  if (u.type === 'F') {
    const [x, , z] = unitPos('F', u.loc);
    const [cx, , cz] = posOf(u.loc);
    if (Math.hypot(x - cx, z - cz) < 0.05) return Math.PI / 2;
    return Math.atan2(x - cx, z - cz) + Math.PI / 2;
  }
  return 0.35;
}

/** Halo animé au-dessus d'une unité qui attend encore un ordre : un faisceau qui monte et un losange qui flotte. */
function PendingHalo() {
  const beam = useRef<THREE.Mesh>(null);
  const gem = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const phase = useMemo(() => Math.random() * 6, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    const p = (t * 0.8) % 1; // anneau qui s'élargit et s'efface
    if (ring.current) { ring.current.scale.setScalar(0.6 + p * 0.7); (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - p); }
    if (beam.current) (beam.current.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(t * 3) * 0.1;
    if (gem.current) { gem.current.position.y = 1.05 + Math.sin(t * 2.6) * 0.08; gem.current.rotation.y = t * 1.5; }
  });
  return (
    <group>
      <mesh ref={ring} position={[0, 0.06, 0]} rotation-x={-Math.PI / 2} raycast={noRay} renderOrder={6}>
        <ringGeometry args={[0.5, 0.58, 32]} /><meshBasicMaterial color="#ffd95a" transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={beam} position={[0, 0.55, 0]} raycast={noRay} renderOrder={6}>
        <cylinderGeometry args={[0.05, 0.22, 0.9, 16, 1, true]} />
        <meshBasicMaterial color="#ffe38a" transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={gem} position={[0, 1.05, 0]} raycast={noRay}>
        <octahedronGeometry args={[0.1, 0]} /><meshBasicMaterial color="#ffcf3a" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Units({ state, units, dislodged, selected, pending, onProvinceClick }: { state: GameState; units: Unit[]; dislodged: Unit[]; selected?: string; pending?: Set<string>; onProvinceClick?: (p: string) => void }) {
  return (
    <group>
      {units.map((u) => (
        <group key={`${u.power}-${u.loc}`} position={unitPos(u.type, u.loc)} onClick={(e) => { e.stopPropagation(); onProvinceClick?.(provOf(u.loc)); }}>
          <group rotation-y={restYaw(u, state)}><UnitMesh unit={u} selected={selected === u.loc} /></group>
          {pending?.has(u.loc) && selected !== u.loc && <PendingHalo />}
        </group>
      ))}
      {dislodged.map((u) => {
        const [x, y, z] = unitPos(u.type, u.loc);
        return (
          <group key={`d-${u.loc}`} position={[x + 0.5, y, z - 0.4]} scale={0.8} onClick={(e) => { e.stopPropagation(); onProvinceClick?.(provOf(u.loc)); }}>
            <UnitMesh unit={u} dislodged selected={selected === u.loc} />
            {pending?.has(u.loc) && selected !== u.loc && <PendingHalo />}
          </group>
        );
      })}
    </group>
  );
}

const ANIM_MS = 4600;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

type AnimKind = 'stay' | 'move' | 'bounce' | 'dislodged' | 'build' | 'disband';
interface AnimItem {
  unit: Unit; from: THREE.Vector3; to: THREE.Vector3; kind: AnimKind;
  heading: number; // direction du déplacement
  scene: number; // scène de la séquence (-1 : aucune)
  fire?: THREE.Vector3; // cible d'un tir (attaque ou soutien)
  anim: React.MutableRefObject<UnitAnim>;
}

/** Rejoue la résolution d'une phase : les chars roulent et tirent, les navires fument, les délogés reculent. */
const SCENE_MS = 2800;
const sceneCenter = (p: string): [number, number] => { const [x, , z] = anchor(p); return [x, z]; };

function AnimatedUnits({ record, onDone, onProvinceClick, sequence, onScene, press, hold }: {
  record: PhaseRecord; after: GameState; onDone?: () => void; onProvinceClick?: (p: string) => void;
  /** Résolution jouée scène par scène, caméra en survol. */
  sequence?: boolean; onScene?: (i: number, scenes: SeqScene[], turn: number | null) => void;
  press?: PressOpts;
  /** la prise de parole `turn` de la scène `scene` doit-elle continuer ? */
  hold?: (scene: number, turn: number, powers: Power[]) => boolean;
}) {
  const acc = useRef(0);
  const start = useRef<number | null>(null);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const done = useRef(false);
  const scenes = useMemo(() => (sequence ? buildScenes(record, sceneCenter, press) : []), [record, sequence]); // eslint-disable-line react-hooks/exhaustive-deps
  // début de chaque scène : le mouvement, puis la conférence de presse
  const starts = useMemo(() => { let t = 0; return scenes.map((sc) => { const s0 = t; t += SCENE_MS + pressMs(sc); return s0; }); }, [scenes]);
  const lastKey = useRef('');
  const { camera, controls } = useThree() as unknown as { camera: THREE.Camera; controls: { target: THREE.Vector3; update: () => void } | null };
  const saved = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const lastScene = useRef(-2);
  useEffect(() => {
    if (!sequence || !controls) return;
    saved.current = { pos: camera.position.clone(), target: controls.target.clone() };
    return () => {
      if (saved.current) { camera.position.copy(saved.current.pos); controls.target.copy(saved.current.target); controls.update(); }
    };
  }, [sequence, camera, controls]);
  const shots = useMemo(() => scenes.map((sc) => {
    const pts = sc.provs.map(sceneCenter);
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const spread = Math.max(...pts.map((p) => Math.hypot(p[0] - cx, p[1] - cz)));
    const h = Math.min(26, Math.max(9, 7 + spread * 3.2));
    return { target: new THREE.Vector3(cx, 0, cz), pos: new THREE.Vector3(cx, h, cz + h * 0.42) };
  }), [scenes]);

  const items = useMemo(() => {
    const st = record.state;
    const list: AnimItem[] = [];
    const v = (type: 'A' | 'F', loc: string) => new THREE.Vector3(...unitPos(type, loc));
    const occupied = new Set(st.units.map((u) => provOf(u.loc)));
    const mk = (unit: Unit, from: THREE.Vector3, to: THREE.Vector3, kind: AnimKind, fire?: THREE.Vector3): AnimItem => ({
      unit, from, to, kind, fire,
      heading: from.distanceTo(to) > 0.01 ? Math.atan2(to.x - from.x, to.z - from.z) : restYaw(unit, st),
      anim: { current: idleAnim() },
      scene: -1,
    });
    const base = st.phase === 'R' ? st.dislodged.map((d) => d.unit) : st.units;
    for (const u of base) {
      const o = record.orders.find((x) => 'loc' in x.order && provOf(x.order.loc) === provOf(u.loc) && x.power === u.power);
      const from = v(u.type, u.loc);
      if (st.phase === 'R') {
        if (o?.order.type === 'R' && o.result === 'ok') list.push(mk(u, from, v(u.type, o.order.to), 'move'));
        else list.push(mk(u, from, from, 'disband'));
        continue;
      }
      if (st.phase === 'A' && o?.order.type === 'D') { list.push(mk(u, from, from, 'disband')); continue; }
      if (o?.order.type === 'M') {
        const to = v(u.type, o.order.to);
        const attack = occupied.has(provOf(o.order.to)) ? to : undefined;
        if (o.result === 'ok') list.push(mk(u, from, to, 'move', attack));
        else list.push(mk(u, from, to, o.dislodged ? 'dislodged' : 'bounce', to));
      } else if (o?.order.type === 'S') {
        const target = new THREE.Vector3(...anchor(o.order.to ?? o.order.target));
        const it = mk(u, from, from, o.dislodged ? 'dislodged' : 'stay', target);
        list.push(it);
      } else list.push(mk(u, from, from, o?.dislodged ? 'dislodged' : 'stay'));
    }
    if (st.phase === 'R') for (const u of st.units) { const p = v(u.type, u.loc); list.push(mk(u, p, p, 'stay')); }
    if (st.phase === 'A') for (const o of record.orders) {
      if (o.order.type === 'B' && o.result === 'ok') {
        const u: Unit = { type: o.order.unit, power: o.power, loc: o.order.loc };
        const p = v(u.type, u.loc);
        list.push(mk(u, p, p, 'build'));
      }
    }
    // scène de chaque unité : celle de son ordre (ou de la case qu'elle défend)
    if (sequence) {
      list.forEach((it) => {
        const loc = provOf(it.unit.loc);
        it.scene = scenes.findIndex((sc) => sc.orders.some((o) => 'loc' in o.order && provOf(o.order.loc) === loc && o.power === it.unit.power));
      });
    }
    return list;
  }, [record, scenes, sequence]);

  useFrame(({ clock }, dt) => {
    const now = clock.elapsedTime * 1000;
    if (start.current === null) { start.current = now; acc.current = 0; }
    // horloge de la résolution : elle s'arrête au bout d'une prise de parole tant que l'orateur n'a pas fini
    let elapsed = acc.current + (now - start.current);
    start.current = now;
    const n = scenes.length;
    if (sequence && hold) {
      let ci = -1;
      for (let i = 0; i < n; i++) if (acc.current >= starts[i]) ci = i;
      if (ci >= 0 && scenes[ci].press) {
        let end = starts[ci] + SCENE_MS;
        for (let j = 0; j < scenes[ci].press!.turns.length; j++) {
          const t0 = end; end += scenes[ci].press!.turns[j].ms;
          if (acc.current >= t0 && acc.current < end && elapsed >= end - 1 && hold(ci, j, scenes[ci].press!.turns[j].powers)) { elapsed = end - 1; break; }
        }
      }
    }
    acc.current = elapsed;
    const total = sequence ? (n ? starts[n - 1] + SCENE_MS + pressMs(scenes[n - 1]) : SCENE_MS) + 400 : ANIM_MS;
    const gt = Math.min(1, elapsed / total);
    let cur = sequence ? (n ? 0 : -1) : -1;
    if (sequence) for (let i = 0; i < n; i++) if (elapsed >= starts[i]) cur = i;
    let turn: number | null = null;
    if (sequence && cur >= 0 && scenes[cur].press) {
      let off = elapsed - starts[cur] - SCENE_MS;
      if (off >= 0) scenes[cur].press!.turns.forEach((tu, j) => { if (off >= 0 && turn === null && off < tu.ms) turn = j; off -= tu.ms; });
    }
    const key = `${cur}|${turn}`;
    if (sequence && key !== lastKey.current) { lastKey.current = key; lastScene.current = cur; onScene?.(cur, scenes, turn); }
    // caméra : survol de la scène en cours
    if (sequence && controls && shots[cur]) {
      const k = 1 - Math.exp(-dt * 3.5);
      camera.position.lerp(shots[cur].pos, k);
      controls.target.lerp(shots[cur].target, k);
      controls.update();
    }
    items.forEach((it, i) => {
      const g = refs.current[i];
      if (!g) return;
      const t = !sequence ? gt : it.scene < 0 ? 1 : Math.min(1, Math.max(0, (elapsed - starts[it.scene] - 250) / (SCENE_MS - 250)));
      if (sequence && it.scene >= 0 && elapsed < starts[it.scene]) { it.anim.current.fireAt = -1; }
      const a = it.anim.current;
      const m = Math.min(1, Math.max(0, (t - 0.2) / 0.48)); // phase de déplacement
      g.scale.setScalar(1);
      g.rotation.set(0, it.heading, 0);
      // visée et tir au début de la phase
      if (it.fire) {
        const dir = Math.atan2(it.fire.x - g.position.x, it.fire.z - g.position.z);
        let rel = dir - it.heading;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        a.aim = t < 0.75 ? rel : 0;
        if (t > 0.1 && a.fireAt < 0) a.fireAt = performance.now();
        if (t > 0.42 && a.fireAt > 0 && performance.now() - a.fireAt > 1500 && it.kind !== 'stay') a.fireAt = performance.now();
      } else a.aim = 0;
      a.moving = 0;
      if (it.kind === 'move') {
        g.position.lerpVectors(it.from, it.to, ease(m));
        a.moving = m > 0 && m < 1 ? 1 : 0;
        // chars et navires suivent la surface (un navire peut longer sa côte)
        g.position.y = surfaceAt(g.position.x, g.position.z);
      } else if (it.kind === 'bounce' || (it.kind === 'dislodged' && !it.from.equals(it.to))) {
        const k = m < 0.5 ? ease(m * 2) * 0.4 : ease((1 - m) * 2) * 0.4;
        g.position.lerpVectors(it.from, it.to, k);
        g.position.y = surfaceAt(g.position.x, g.position.z);
        a.moving = m > 0 && m < 1 ? 1 : 0;
      } else {
        g.position.copy(it.from);
        if (it.kind === 'stay' || it.kind === 'dislodged') g.rotation.y = it.fire ? it.heading : restYaw(it.unit, record.state);
      }
      if (it.kind === 'dislodged' && t > 0.68) {
        const d = (t - 0.68) / 0.32;
        g.position.x += Math.sin(d * 50) * 0.05 * (1 - d);
        g.rotation.z = d * 0.7;
        g.position.y -= d * 0.2;
      }
      if (it.kind === 'disband') {
        const d = Math.max(0, (t - 0.2) / 0.6);
        g.scale.setScalar(Math.max(0.001, 1 - d));
        g.position.y -= d * 0.3;
      }
      if (it.kind === 'build') g.scale.setScalar(Math.max(0.001, ease(Math.min(1, Math.max(0, (t - 0.2) / 0.5)))));
    });
    if (gt >= 1 && !done.current) { done.current = true; onDone?.(); }
  });

  return (
    <group>
      {items.map((it, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g; }} onClick={(e) => { e.stopPropagation(); onProvinceClick?.(provOf(it.unit.loc)); }}>
          <UnitMesh unit={it.unit} dislodged={it.kind === 'dislodged'} anim={it.anim} />
        </group>
      ))}
    </group>
  );
}

/** Point posé au-dessus du sol. */
const up = (v: [number, number, number], l: number) => new THREE.Vector3(v[0], v[1] + l, v[2]);

function OrderArrow({ spec }: { spec: ArrowSpec }) {
  const { order, power, result } = spec;
  const ut = spec.unitType ?? 'A';
  const color = spec.preview ? '#fff6d0' : POWER_INFO[power].color;
  const failed = result && result !== 'ok';
  const lift = 0.45;
  if (order.type === 'M' || order.type === 'R') {
    const a = up(unitPos(ut, order.loc), lift);
    const b = up(unitPos(ut, order.to), lift);
    const mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + a.distanceTo(b) * 0.25);
    const end = b.clone().lerp(mid, 0.18);
    return (
      <group>
        <QuadraticBezierLine start={a} end={end} mid={mid} color={failed ? '#ff5a4e' : color} lineWidth={3.2} dashed={spec.preview || (order.type === 'M' && !!order.viaConvoy)} dashSize={0.2} gapSize={0.12} />
        <ArrowHead from={mid} to={end} color={failed ? '#ff5a4e' : color} />
        {failed && <Cross at={end} />}
      </group>
    );
  }
  if (order.type === 'S') {
    const a = up(unitPos(ut, order.loc), lift);
    const from = up(anchor(order.target), lift);
    const b = order.to ? from.clone().lerp(up(anchor(order.to), lift), 0.6) : from;
    const mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + 0.5);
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
    const a = new THREE.Vector3(...anchor(order.loc)).setY(SEA_H + 0.3);
    const f = up(anchor(order.from), 0.3);
    const t = up(anchor(order.to), 0.3);
    return (
      <group>
        <Line points={[f, a, t]} color={failed ? '#ff5a4e' : color} lineWidth={1.6} dashed dashSize={0.06} gapSize={0.1} />
      </group>
    );
  }
  if (order.type === 'H') {
    const [x, y, z] = unitPos(ut, order.loc);
    return (
      <mesh position={[x, y + 0.03, z]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.5, 0.58, 6]} />
        <meshBasicMaterial color={color} />
      </mesh>
    );
  }
  if (order.type === 'B') {
    const [x, y, z] = order.unit === 'F' ? unitPos('F', order.loc) : anchor(order.loc);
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
    const [x, y, z] = anchor(order.loc);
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
