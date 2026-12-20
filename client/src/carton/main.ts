// Banc d'essai du négociateur en carton (fenêtre pop-up indépendante du jeu).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Cutout, StickerMesh, stickerThumb, ST_THICK, THICK } from './Cutout';
import { CHARACTERS, EMOTIONS, anchors, type Emotion, type Face } from './characters';
import { S } from './sketch';
import { buildBadge } from './badge';
import { STICKERS, CATS, bbox, type Cat } from './stickers';
import { drawFlag, POWERS, mapColor, type PowerId } from './flags';

const DESK = { hw: 1.4, top: 0.06, back: 0.6, front: 1.4 };
const Y0 = -0.6;          // pied de la découpe, caché derrière le bureau
const STEP = 1 / 10;      // mouvements image par image (10 images/s), comme en animation papier

// ---------- scène ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
document.getElementById('stage')!.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
camera.position.set(0, 1.12, 3.1);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.74, 0.3);
controls.enableDamping = true;
controls.minDistance = 1.4; controls.maxDistance = 7;
controls.maxPolarAngle = Math.PI * 0.62;
controls.update();

function curtainTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  for (let x = 0; x < 1024; x++) {
    const k = 0.5 + 0.5 * Math.sin((x / 1024) * Math.PI * 2 * 14) * 0.8 + 0.2 * Math.sin((x / 1024) * Math.PI * 2 * 37);
    g.fillStyle = `hsl(352, 62%, ${12 + k * 22}%)`; g.fillRect(x, 0, 1, 512);
  }
  const v = g.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, 'rgba(0,0,0,0.55)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = v; g.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const curtain = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), new THREE.MeshStandardMaterial({ map: curtainTexture(), roughness: 1 }));
curtain.position.set(0, 1.4, -1.6); curtain.receiveShadow = true;
scene.add(curtain);

function woodTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 128; y++) { g.fillStyle = `hsl(24, 45%, ${24 + 6 * Math.sin(y * 0.35 + Math.sin(y * 0.05) * 4) + Math.random() * 2}%)`; g.fillRect(0, y, 512, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 });
const deskD = DESK.front - DESK.back;
const desk = new THREE.Mesh(new THREE.BoxGeometry(DESK.hw * 2, 1.0, deskD), wood);
desk.position.set(0, DESK.top - 0.5, (DESK.front + DESK.back) / 2); desk.receiveShadow = true; desk.castShadow = true;
scene.add(desk);
const rail = new THREE.Mesh(new THREE.BoxGeometry(DESK.hw * 2 + 0.1, 0.06, 0.08), new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.8, roughness: 0.3 }));
rail.position.set(0, 0.03, DESK.front + 0.02); scene.add(rail);
const blotter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.012, 0.42), new THREE.MeshStandardMaterial({ color: '#2f5a3c', roughness: 0.9 }));
blotter.position.set(0, DESK.top + 0.006, DESK.back + 0.35); blotter.receiveShadow = true; scene.add(blotter);

scene.add(new THREE.HemisphereLight('#fff1dc', '#3a2020', 1.0));
const key = new THREE.DirectionalLight('#fff2dd', 2.4);
key.position.set(1.6, 3.2, 3); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1, near: 0.5, far: 12 });
key.shadow.bias = -0.0005; key.shadow.radius = 3;
scene.add(key);
const fill = new THREE.DirectionalLight('#bcd4ff', 0.6); fill.position.set(-3, 1.5, 2); scene.add(fill);
const rim = new THREE.DirectionalLight('#ffffff', 1.2); rim.position.set(-1, 2.5, -3); scene.add(rim);

const cut = new Cutout();
cut.root.position.set(0, Y0, 0.3);
scene.add(cut.root);

// ---------- réglages du personnage (retenus d'une visite à l'autre) ----------
/** un accessoire posé : position (unités de conception), taille, rotation */
interface Placed { id: string; x: number; y: number; s: number; r: number }
interface Cfg { char: string; power: PowerId; stickers: Record<string, Placed[]> }
const qs = new URLSearchParams(location.search);
const cfg: Cfg = { char: 'diplomate', power: 'FRA', stickers: {}, ...JSON.parse(localStorage.getItem('carton.cfg') ?? '{}') };
if (qs.has('char')) cfg.char = qs.get('char')!;
if (qs.has('power')) cfg.power = qs.get('power') as PowerId;
if (qs.has('st')) cfg.stickers[cfg.char] = qs.get('st')!.split(',').filter(Boolean).map((t) => { const [id, x, y, s, r] = t.split(':'); return { id, x: +x, y: +y, s: +(s || 1), r: +(r || 0) }; });
const save = () => { if (!qs.has('t')) localStorage.setItem('carton.cfg', JSON.stringify(cfg)); };
// dans le jeu (fenêtre intégrée) : la puissance est celle du joueur, et on valide son personnage pour la partie
const embed = qs.has('embed');
if (embed) {
  document.body.classList.add('embed');
  document.getElementById('powers')!.style.display = 'none';
  const head = document.querySelector('header')!;
  head.querySelector('h1')!.textContent = 'Ton négociateur';
  const ok = document.createElement('button');
  ok.className = 'on'; ok.textContent = '✅ C’est moi !'; ok.style.marginLeft = 'auto';
  ok.addEventListener('click', () => parent.postMessage({ type: 'carton:save', puppet: { char: cfg.char, stickers: (cfg.stickers[cfg.char] ?? []).map(({ id, x, y, s, r }) => ({ id, x, y, s, r })) } }, location.origin));
  head.appendChild(ok);
}

// ---------- accessoires posés ----------
const SDEF = new Map(STICKERS.map((d) => [d.id, d]));
let placed: { p: Placed; m: StickerMesh }[] = [];
let selected: { p: Placed; m: StickerMesh } | null = null;
const list = () => (cfg.stickers[cfg.char] ??= []);
/** rayon approximatif d'un accessoire posé (unités de conception) */
function radius(e: { p: Placed; m: StickerMesh }) { const b = bbox(e.m.def); return Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.5 * e.p.s; }
/** Les accessoires sont collés à plat sur la feuille ; ils ne s'empilent que là où ils se chevauchent. */
function relayout() {
  const z: number[] = [];
  placed.forEach((e, i) => {
    let zi = THICK / 2 + 0.0018;
    for (let j = 0; j < i; j++) {
      const o = placed[j];
      if (Math.hypot(o.p.x - e.p.x, o.p.y - e.p.y) < radius(o) + radius(e)) zi = Math.max(zi, z[j] + ST_THICK + 0.0006);
    }
    z.push(zi);
    e.m.group.position.set(e.p.x * S, e.p.y * S, zi);
    e.m.group.rotation.set(0, 0, e.p.r);
    e.m.group.scale.set(e.p.s, e.p.s, 1);
  });
}
function rebuildStickers() {
  for (const e of placed) { cut.board.remove(e.m.group); e.m.dispose(); }
  placed = list().filter((p) => SDEF.has(p.id)).map((p) => ({ p, m: new StickerMesh(SDEF.get(p.id)!, mapColor(cfg.power)) }));
  for (const e of placed) cut.board.add(e.m.group);
  selected = null; relayout();
}
function addSticker(id: string, x: number, y: number) {
  const p: Placed = { id, x, y, s: 1, r: 0 };
  list().push(p);
  const e = { p, m: new StickerMesh(SDEF.get(id)!, mapColor(cfg.power)) };
  placed.push(e); cut.board.add(e.m.group); relayout(); select(e); save();
}
function removeSticker(e: { p: Placed; m: StickerMesh }) {
  cut.board.remove(e.m.group); e.m.dispose();
  placed = placed.filter((x) => x !== e);
  cfg.stickers[cfg.char] = list().filter((x) => x !== e.p);
  if (selected === e) selected = null;
  relayout(); save();
}
function select(e: { p: Placed; m: StickerMesh } | null) {
  selected?.m.setSelected(false);
  selected = e;
  if (e) {
    // au premier plan
    placed = [...placed.filter((x) => x !== e), e];
    cfg.stickers[cfg.char] = placed.map((x) => x.p);
    e.m.setSelected(true); relayout();
  }
}
/** Où poser un accessoire cliqué (sans glisser) : selon sa catégorie */
function defaultSpot(cat: Cat): [number, number] {
  const d = cut.def, A = anchors(d);
  switch (cat) {
    case 'chapeaux': return [0, d.hatY];
    case 'cheveux': return [0, d.head.y + d.head.h * 0.6];
    case 'visage': return [0, (A.noseY + A.mouthY) / 2];
    case 'cou': return [0, d.sh.y - 10];
    case 'objets': return [d.sh.w * 0.45, d.sh.y - 110];
    case 'rigolo': return [d.head.w * 1.15, d.head.y + d.head.h * 0.75];
  }
}

function apply() {
  const def = CHARACTERS.find((c) => c.id === cfg.char) ?? CHARACTERS[0];
  if (cut.def !== def) { cut.setCharacter(def); rebuildStickers(); }
  for (const e of placed) e.m.setColor(mapColor(cfg.power));
  if (thumbPower !== cfg.power) { thumbs.clear(); thumbPower = cfg.power; fillBox(); }
  cut.slots.badge.clear();
  cut.slots.badge.add(buildBadge(drawFlag(cfg.power)));
  document.querySelectorAll<HTMLButtonElement>('[data-power]').forEach((b) => b.classList.toggle('on', b.dataset.power === cfg.power));
  document.querySelectorAll<HTMLButtonElement>('[data-char]').forEach((b) => b.classList.toggle('on', b.dataset.char === def.id));
  save();
}

// ---------- parole : micro ou démo ----------
let demo = false, micOn = false, micLevel = 0;
let analyser: AnalyserNode | null = null; let micStream: MediaStream | null = null;
const buf = new Float32Array(1024);
let audioCtx: AudioContext | null = null;
async function openMic() {
  micStream?.getTracks().forEach((t) => t.stop());
  const id = ($('micSelect') as HTMLSelectElement).value;
  micStream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: id ? { exact: id } : undefined, echoCancellation: true, noiseSuppression: true } });
  audioCtx ??= new AudioContext();
  await audioCtx.resume();
  analyser = audioCtx.createAnalyser(); analyser.fftSize = 1024;
  audioCtx.createMediaStreamSource(micStream).connect(analyser);
}
async function toggleMic() {
  if (micOn) { micStream?.getTracks().forEach((t) => t.stop()); micStream = null; analyser = null; micOn = false; refreshTalkButtons(); return; }
  try { await openMic(); micOn = true; demo = false; await listMics(); }
  catch (e) { alertBox(`Micro indisponible : ${(e as Error).message}`); }
  refreshTalkButtons();
}
/** Remplit la liste des micros ; le choix est retenu d'une visite à l'autre. */
async function listMics() {
  const sel = $('micSelect') as HTMLSelectElement;
  const saved = localStorage.getItem('carton.mic') ?? '';
  const devs = (await navigator.mediaDevices?.enumerateDevices?.() ?? []).filter((d) => d.kind === 'audioinput');
  sel.innerHTML = `<option value="">Micro par défaut</option>` + devs.filter((d) => d.deviceId && d.deviceId !== 'default')
    .map((d, i) => `<option value="${d.deviceId}">${(d.label || `Micro ${i + 1}`).replace(/</g, '&lt;')}</option>`).join('');
  sel.value = [...sel.options].some((o) => o.value === saved) ? saved : '';
}
let micGain = Number(localStorage.getItem('carton.gain') ?? '1');
let syl = { start: 0, dur: 0.15, amp: 0, left: 0, pauseUntil: 0 };
function demoLevel(t: number) {
  if (t < syl.pauseUntil) return 0;
  if (t > syl.start + syl.dur) {
    if (syl.left <= 0) { syl.left = 4 + Math.floor(Math.random() * 9); syl.pauseUntil = t + 0.35 + Math.random() * 0.6; return 0; }
    syl = { ...syl, start: t + Math.random() * 0.05, dur: 0.1 + Math.random() * 0.14, amp: 0.45 + Math.random() * 0.55, left: syl.left - 1 };
  }
  const ph = (t - syl.start) / syl.dur;
  return ph < 0 ? 0 : syl.amp * Math.pow(Math.sin(Math.PI * ph), 0.7);
}
function speechLevel(t: number) {
  if (analyser) {
    analyser.getFloatTimeDomainData(buf);
    let s = 0; for (const x of buf) s += x * x;
    const lv = Math.min(1, Math.max(0, (Math.sqrt(s / buf.length) * micGain - 0.012) * 9));
    micLevel = lv > micLevel ? lv : micLevel * 0.8;
    return micLevel;
  }
  return demo ? demoLevel(t) : 0;
}

// ---------- interface ----------
function $(id: string) { return document.getElementById(id)!; }
function alertBox(msg: string) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 3500); }
$('powers').innerHTML = (Object.keys(POWERS) as PowerId[]).map((p) =>
  `<button data-power="${p}" title="${POWERS[p].name}" style="--c:${POWERS[p].fur}"><span></span>${POWERS[p].name}</button>`).join('');
$('powers').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.power) { cfg.power = b.dataset.power as PowerId; apply(); } });
$('chars').innerHTML = CHARACTERS.map((c) => `<button data-char="${c.id}">${c.name}</button>`).join('');
$('chars').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.char) { cfg.char = b.dataset.char; apply(); } });
// boîte à accessoires : onglets + vignettes à glisser sur le personnage (ou à cliquer)
let cat: Cat = 'chapeaux';
const thumbs = new Map<string, string>();
let thumbPower = '';
function fillBox() {
  $('cats').innerHTML = CATS.map((c) => `<button data-cat="${c.id}" class="${c.id === cat ? 'on' : ''}">${c.label}</button>`).join('');
  $('grid').innerHTML = STICKERS.filter((d) => d.cat === cat).map((d) => {
    if (!thumbs.has(d.id)) thumbs.set(d.id, stickerThumb(d, mapColor(cfg.power)));
    return `<div class="thumb" draggable="true" data-st="${d.id}" title="${d.name}"><img src="${thumbs.get(d.id)}" alt="" draggable="false"><span>${d.name}</span></div>`;
  }).join('');
}
$('cats').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.cat) { cat = b.dataset.cat as Cat; fillBox(); } });
$('grid').addEventListener('dragstart', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('.thumb'); if (!t) return;
  e.dataTransfer!.setData('text/plain', t.dataset.st!); e.dataTransfer!.effectAllowed = 'copy';
  const img = t.querySelector('img')!; e.dataTransfer!.setDragImage(img, img.width / 2, img.height / 2);
});
$('grid').addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('.thumb'); if (!t) return;
  const d = SDEF.get(t.dataset.st!)!; const [x, y] = defaultSpot(d.cat); addSticker(d.id, x, y);
});
$('clear').addEventListener('click', () => { for (const e of [...placed]) removeSticker(e); });
fillBox();
$('emotions').innerHTML = EMOTIONS.map((e) => `<button data-emo="${e.id}"><kbd>${e.key}</kbd>${e.label}</button>`).join('');
let emotion: Emotion = 'neutre';
function setEmotion(e: Emotion) { emotion = e; document.querySelectorAll<HTMLButtonElement>('[data-emo]').forEach((b) => b.classList.toggle('on', b.dataset.emo === e)); }
$('emotions').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.emo) setEmotion(b.dataset.emo as Emotion); });
$('mic').addEventListener('click', toggleMic);
$('micSelect').addEventListener('change', async () => {
  localStorage.setItem('carton.mic', ($('micSelect') as HTMLSelectElement).value);
  if (micOn) { try { await openMic(); } catch (e) { alertBox(`Micro indisponible : ${(e as Error).message}`); } }
});
($('gain') as HTMLInputElement).value = String(micGain);
$('gain').addEventListener('input', (e) => { micGain = Number((e.target as HTMLInputElement).value); localStorage.setItem('carton.gain', String(micGain)); });
navigator.mediaDevices?.addEventListener?.('devicechange', () => { void listMics(); });
void listMics();
$('demo').addEventListener('click', () => { demo = !demo; if (demo && micOn) void toggleMic(); refreshTalkButtons(); });
function refreshTalkButtons() { $('mic').classList.toggle('on', micOn); $('demo').classList.toggle('on', demo); }
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'SELECT') return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { removeSticker(selected); return; }
  const em = EMOTIONS.find((x) => x.key === e.key); if (em) setEmotion(em.id);
  if (e.key === ' ') { demo = !demo; refreshTalkButtons(); e.preventDefault(); }
});
function resize() {
  const el = $('stage'); const w = el.clientWidth, h = el.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h; camera.fov = w / h < 0.8 ? 38 : 30; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------- souris : déposer, déplacer, redimensionner, tourner, retirer ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const canvas = renderer.domElement;
function aim(x: number, y: number) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}
/** point visé sur la feuille (le personnage et la feuille transparente autour), en unités de conception */
function onCharacter(): THREE.Vector2 | null {
  const h = ray.intersectObject(cut.sheet, false)[0];
  if (!h) return null;
  const l = cut.board.worldToLocal(h.point.clone());
  return new THREE.Vector2(l.x / S, l.y / S);
}
function stickerUnder() {
  const hits = ray.intersectObjects(placed.map((e) => e.m.group), true);
  if (!hits.length) return null;
  let o: THREE.Object3D | null = hits[0].object;
  while (o && !placed.some((e) => e.m.group === o)) o = o.parent;
  return placed.find((e) => e.m.group === o) ?? null;
}
/** point de la souris dans le plan du carton (unités de conception) */
function onBoardPlane(): THREE.Vector2 | null {
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(cut.board.getWorldQuaternion(new THREE.Quaternion()));
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, cut.board.localToWorld(new THREE.Vector3(0, 0, THICK / 2)));
  const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
  if (!p) return null;
  const l = cut.board.worldToLocal(p);
  return new THREE.Vector2(l.x / S, l.y / S);
}
canvas.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; cut.showSheet(true); });
canvas.addEventListener('dragleave', () => cut.showSheet(false));
canvas.addEventListener('drop', (e) => {
  e.preventDefault(); cut.showSheet(false);
  const id = e.dataTransfer!.getData('text/plain'); if (!SDEF.has(id)) return;
  aim(e.clientX, e.clientY);
  const p = onCharacter() ?? onBoardPlane();
  if (!p || !onCharacter()) { alertBox('Lâche l’accessoire sur le personnage ou juste à côté'); return; }
  addSticker(id, p.x, p.y);
});
let drag: { e: { p: Placed; m: StickerMesh }; dx: number; dy: number } | null = null;
canvas.addEventListener('pointerdown', (ev) => {
  aim(ev.clientX, ev.clientY);
  const e = stickerUnder();
  if (!e) { select(null); return; }
  select(e);
  const p = onBoardPlane(); if (!p) return;
  drag = { e, dx: e.p.x - p.x, dy: e.p.y - p.y };
  controls.enabled = false; canvas.setPointerCapture(ev.pointerId); cut.showSheet(true);
}, { capture: true });
canvas.addEventListener('pointermove', (ev) => {
  aim(ev.clientX, ev.clientY);
  if (!drag) { canvas.style.cursor = stickerUnder() ? 'grab' : 'default'; return; }
  canvas.style.cursor = 'grabbing';
  const p = onBoardPlane(); if (!p) return;
  drag.e.p.x = p.x + drag.dx; drag.e.p.y = p.y + drag.dy; relayout();
});
canvas.addEventListener('pointerup', (ev) => {
  if (!drag) return;
  aim(ev.clientX, ev.clientY);
  // lâché hors du personnage : on le retire
  if (!onCharacter()) { removeSticker(drag.e); alertBox('Accessoire retiré'); } else save();
  drag = null; controls.enabled = true; cut.showSheet(false);
});
// molette sur un accessoire : taille (Maj : rotation) ; ailleurs, la molette zoome la caméra
$('stage').addEventListener('wheel', (ev) => {
  aim(ev.clientX, ev.clientY);
  const e = stickerUnder(); if (!e) return;
  ev.preventDefault(); ev.stopPropagation();
  const d = Math.sign(ev.deltaY || ev.deltaX);
  if (ev.shiftKey) e.p.r -= d * 0.12;
  else e.p.s = Math.min(3, Math.max(0.3, e.p.s * (1 - d * 0.08)));
  select(e); relayout(); save();
}, { capture: true, passive: false });

// ---------- animation image par image ----------
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const meter = $('meter') as HTMLDivElement;
let talkAvg = 0, blinkAt = 2, blinkUntil = 0, lastStep = -1, lookAt = 0, look = 0;
const face: Face = { emo: 'neutre', mouth: 0, blink: false, look: 0 };
/** Pose du carton selon l'émotion et la parole (calculée seulement à chaque image de l'animation). */
function boardPose(t: number, talk: number) {
  // au repos le carton ne bouge pas (seul le trait vibre) ; il ne s'anime que quand on parle.
  // `talk` retombe lentement : il continue un peu après la fin d'une phrase.
  const m = talk;
  const k = { x: 0, y: 0, rx: 0, ry: m * 0.14 * Math.sin(t * 1.3), rz: 0 };
  k.y += m * 0.03 * Math.abs(Math.sin(t * 9)); k.rz += m * 0.035 * Math.sin(t * 3.1); k.rx += m * 0.03 * Math.sin(t * 4.7);
  // l'émotion donne une attitude fixe, et sa façon de bouger quand on parle
  switch (emotion) {
    case 'joie': k.y += m * 0.035 * Math.abs(Math.sin(t * 5)); k.rz += m * 0.06 * Math.sin(t * 2.5); break;
    case 'colere': k.rx -= 0.07; k.x += m * 0.014 * Math.sin(t * 31); k.rz += m * 0.014 * Math.sin(t * 27); break;
    case 'tristesse': k.rx -= 0.05; k.y -= 0.05; k.rz += 0.06; k.ry *= 0.3; break;
    case 'surprise': k.y += 0.04; k.rx += 0.07; break;
    case 'mefiance': k.ry += 0.45; k.rz -= 0.04; break;
    case 'rire': k.rx += 0.04; k.y += m * 0.045 * Math.abs(Math.sin(t * 8)); k.rz += m * 0.09 * Math.sin(t * 8); break;
  }
  return k;
}
function frame(t: number, dt: number) {
  const lv = qs.has('talk') ? Number(qs.get('talk')) : speechLevel(t);
  talkAvg += (lv - talkAvg) * (1 - Math.exp(-(lv > talkAvg ? 6 : 0.7) * dt));
  meter.style.width = `${Math.round(lv * 100)}%`;
  const step = Math.floor(t / STEP);
  if (step !== lastStep) {
    lastStep = step;
    // une nouvelle image : nouvelle pose, nouvelle bouche, nouveau tremblé du trait
    const k = boardPose(step * STEP, Math.min(1, talkAvg * 2));
    const jm = Math.min(1, talkAvg * 3);   // le petit décalage « fait main » seulement quand il bouge
    const j = (n: number, a: number) => (hash(step * 13 + n) - 0.5) * a * jm;
    cut.root.position.set(k.x + j(1, 0.006), Y0 + k.y + j(2, 0.006), 0.3);
    cut.root.rotation.set(k.rx + j(3, 0.012), k.ry + j(4, 0.02), k.rz + j(5, 0.012));
    face.emo = emotion;
    face.mouth = lv < 0.08 ? 0 : lv < 0.3 ? 1 : lv < 0.6 ? 2 : 3;
    if (t > blinkAt) { blinkUntil = t + 0.15; blinkAt = t + 2.5 + Math.random() * 3.5; }
    face.blink = t < blinkUntil;
    if (t > lookAt) { look = emotion === 'mefiance' ? -0.9 : [0, 0, -0.5, 0.5][Math.floor(Math.random() * 4)]; lookAt = t + 1 + Math.random() * 2.5; }
    face.look = emotion === 'mefiance' ? -0.9 : look;
    const boil = Math.floor(t / 0.125) % 3;
    cut.draw(face, boil, t);
    for (const e of placed) e.m.draw(boil);
  }
  controls.update();
  renderer.render(scene, camera);
}

apply();
setEmotion((qs.get('emo') as Emotion) ?? 'neutre');
refreshTalkButtons(); resize();
if (qs.has('t')) {
  // pose figée pour les captures
  const T = Number(qs.get('t'));
  if (qs.has('cam')) { const [x, y, z] = qs.get('cam')!.split(',').map(Number); camera.position.set(x, y, z); }
  blinkAt = 1e9; lookAt = 1e9;
  frame(T, 1 / 60);
  (window as unknown as { __ready: boolean }).__ready = true;
} else {
  let last = performance.now() / 1000;
  renderer.setAnimationLoop(() => { const now = performance.now() / 1000; const dt = Math.min(0.05, now - last); last = now; frame(now, dt); });
}
(window as unknown as { __carton: unknown }).__carton = { cut, camera, S };
