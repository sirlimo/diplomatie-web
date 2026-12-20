// Banc d'essai du négociateur Muppet (fenêtre pop-up indépendante du jeu).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Muppet, makePose, blendPose, DESK } from './Muppet';
import { EMOTIONS, emotionPose, type Emotion } from './emotions';
import { drawFlag, POWERS, type PowerId } from './flags';

// ---------- scène ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('stage')!.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
camera.position.set(0, 1.45, 4.9);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.72, 0.2);
controls.enableDamping = true;
controls.minDistance = 1.6; controls.maxDistance = 7;
controls.maxPolarAngle = Math.PI * 0.62;
controls.update();

function curtainTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  for (let x = 0; x < 1024; x++) {
    const k = 0.5 + 0.5 * Math.sin(x / 1024 * Math.PI * 2 * 14) * 0.8 + 0.2 * Math.sin(x / 1024 * Math.PI * 2 * 37);
    g.fillStyle = `hsl(352, 62%, ${12 + k * 22}%)`; g.fillRect(x, 0, 1, 512);
  }
  const v = g.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, 'rgba(0,0,0,0.55)'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = v; g.fillRect(0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const curtain = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshStandardMaterial({ map: curtainTexture(), roughness: 1 }));
curtain.position.set(0, 1.4, -1.6); curtain.receiveShadow = true;
scene.add(curtain);

function woodTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 128; y++) { g.fillStyle = `hsl(24, 45%, ${24 + 6 * Math.sin(y * 0.35 + Math.sin(y * 0.05) * 4) + Math.random() * 2}%)`; g.fillRect(0, y, 512, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 });
// le pupitre cache la coupe de la marionnette, comme au théâtre
const deskD = DESK.front - DESK.back;
const desk = new THREE.Mesh(new THREE.BoxGeometry(DESK.hw * 2, 1.0, deskD), wood);
desk.position.set(0, DESK.top - 0.5, (DESK.front + DESK.back) / 2); desk.receiveShadow = true; desk.castShadow = true;
scene.add(desk);
const rail = new THREE.Mesh(new THREE.BoxGeometry(DESK.hw * 2 + 0.1, 0.06, 0.08), new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.8, roughness: 0.3 }));
rail.position.set(0, 0.03, DESK.front + 0.02); scene.add(rail);
const blotter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.012, 0.42), new THREE.MeshStandardMaterial({ color: '#2f5a3c', roughness: 0.9 }));
blotter.position.set(0, DESK.top + 0.006, DESK.back + 0.35); blotter.receiveShadow = true; scene.add(blotter);

scene.add(new THREE.HemisphereLight('#ffe9d0', '#3a2020', 0.9));
const key = new THREE.DirectionalLight('#fff2dd', 2.6);
key.position.set(1.6, 3.2, 3); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1, near: 0.5, far: 10 });
key.shadow.bias = -0.0005; key.shadow.radius = 4;
scene.add(key);
const fill = new THREE.DirectionalLight('#bcd4ff', 0.7); fill.position.set(-3, 1.5, 2); scene.add(fill);
const rim = new THREE.DirectionalLight('#ffffff', 1.6); rim.position.set(-1, 2.5, -3); scene.add(rim);

const muppet = new Muppet(POWERS.FRA.fur);
scene.add(muppet.root);

// ---------- état ----------
let emotion: Emotion = 'neutre';
let power: PowerId = 'FRA';
const cur = makePose(), tgt = makePose();
emotionPose('neutre', cur, 0, 0);
const manualHand: (THREE.Vector3 | null)[] = [null, null];
let manualHead: THREE.Vector2 | null = null;

function setPower(p: PowerId) {
  power = p;
  const info = POWERS[p];
  muppet.setColors(info.fur, info.brow);
  muppet.setFlag(drawFlag(p));
  document.querySelectorAll<HTMLButtonElement>('[data-power]').forEach((b) => b.classList.toggle('on', b.dataset.power === p));
}

// ---------- parole : micro ou démo ----------
let micLevel = 0, demo = false, micOn = false;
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
  try {
    await openMic();
    micOn = true; demo = false;
    await listMics();   // les noms des micros ne sont donnés qu'après l'autorisation
  } catch (e) { alertBox(`Micro indisponible : ${(e as Error).message}`); }
  refreshTalkButtons();
}
/** Remplit la liste des micros ; le choix est retenu d'une visite à l'autre. */
async function listMics() {
  const sel = $('micSelect') as HTMLSelectElement;
  const saved = localStorage.getItem('muppet.mic') ?? '';
  const devs = (await navigator.mediaDevices?.enumerateDevices?.() ?? []).filter((d) => d.kind === 'audioinput');
  sel.innerHTML = `<option value="">Micro par défaut</option>` + devs.filter((d) => d.deviceId && d.deviceId !== 'default')
    .map((d, i) => `<option value="${d.deviceId}">${(d.label || `Micro ${i + 1}`).replace(/</g, '&lt;')}</option>`).join('');
  sel.value = [...sel.options].some((o) => o.value === saved) ? saved : '';
}
let micGain = Number(localStorage.getItem('muppet.gain') ?? '1');
// démo : enveloppe de syllabes (phrases de 4 à 12 syllabes séparées de pauses)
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
    const rms = Math.sqrt(s / buf.length);
    const lv = Math.min(1, Math.max(0, (rms * micGain - 0.012) * 9));
    micLevel = lv > micLevel ? lv : micLevel * 0.82;  // attaque immédiate, relâche douce
    return micLevel;
  }
  return demo ? demoLevel(t) : 0;
}

// ---------- contrôle manuel à la souris ----------
const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let drag: { kind: 'hand'; i: number; plane: THREE.Plane } | { kind: 'head'; x0: number; y0: number; start: THREE.Vector2 } | null = null;
function setMouse(ev: PointerEvent) {
  const r = renderer.domElement.getBoundingClientRect();
  mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
}
function pick(): { kind: 'hand'; i: number } | { kind: 'head' } | null {
  const cands: { o: THREE.Object3D; hit: { kind: 'hand'; i: number } | { kind: 'head' } }[] = [];
  muppet.arms.forEach((a, i) => { cands.push({ o: a.mesh, hit: { kind: 'hand', i } }, { o: a.hand.group, hit: { kind: 'hand', i } }); });
  cands.push({ o: muppet.headMesh, hit: { kind: 'head' } });
  muppet.eyes.forEach((e) => cands.push({ o: e.group, hit: { kind: 'head' } }));
  let best: { d: number; hit: (typeof cands)[0]['hit'] } | null = null;
  for (const c of cands) {
    const meshes: THREE.Object3D[] = [];
    c.o.traverse((m) => { if ((m as THREE.Mesh).isMesh && m.parent && !(m.parent as THREE.Mesh).isMesh) meshes.push(m); });
    if ((c.o as THREE.Mesh).isMesh) meshes.push(c.o);
    const h = ray.intersectObjects(meshes, false)[0];
    if (h && (!best || h.distance < best.d)) best = { d: h.distance, hit: c.hit };
  }
  return best?.hit ?? null;
}
renderer.domElement.addEventListener('pointerdown', (ev) => {
  setMouse(ev);
  const h = pick();
  if (!h) return;
  controls.enabled = false;
  renderer.domElement.setPointerCapture(ev.pointerId);
  if (h.kind === 'hand') {
    const w = muppet.arms[h.i].hand.group.getWorldPosition(new THREE.Vector3());
    const n = camera.getWorldDirection(new THREE.Vector3());
    drag = { kind: 'hand', i: h.i, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, w) };
    manualHand[h.i] = muppet.worldToChest(w);
  } else {
    manualHead ??= new THREE.Vector2();
    drag = { kind: 'head', x0: ev.clientX, y0: ev.clientY, start: manualHead.clone() };
  }
  refreshManual();
});
renderer.domElement.addEventListener('pointermove', (ev) => {
  setMouse(ev);
  if (!drag) { renderer.domElement.style.cursor = pick() ? 'grab' : 'default'; return; }
  renderer.domElement.style.cursor = 'grabbing';
  if (drag.kind === 'hand') {
    const p = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
    if (p) manualHand[drag.i] = muppet.worldToChest(p);
  } else {
    manualHead!.set(drag.start.x + (ev.clientX - drag.x0) * 0.006, drag.start.y + (ev.clientY - drag.y0) * 0.006);
    manualHead!.clampScalar(-0.9, 0.9);
  }
});
renderer.domElement.addEventListener('pointerup', () => { drag = null; controls.enabled = true; });
function releaseAll() { manualHand[0] = manualHand[1] = null; manualHead = null; refreshManual(); }

// ---------- interface ----------
const $ = (id: string) => document.getElementById(id)!;
function alertBox(msg: string) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 3500); }
$('powers').innerHTML = (Object.keys(POWERS) as PowerId[]).map((p) =>
  `<button data-power="${p}" title="${POWERS[p].name}" style="--c:${POWERS[p].fur}"><span></span>${POWERS[p].name}</button>`).join('');
$('powers').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.power) setPower(b.dataset.power as PowerId); });
$('emotions').innerHTML = EMOTIONS.map((e) => `<button data-emo="${e.id}"><kbd>${e.key}</kbd>${e.label}</button>`).join('');
function setEmotion(e: Emotion) {
  emotion = e;
  document.querySelectorAll<HTMLButtonElement>('[data-emo]').forEach((b) => b.classList.toggle('on', b.dataset.emo === e));
}
$('emotions').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.emo) setEmotion(b.dataset.emo as Emotion); });
$('mic').addEventListener('click', toggleMic);
$('micSelect').addEventListener('change', async () => {
  localStorage.setItem('muppet.mic', ($('micSelect') as HTMLSelectElement).value);
  if (micOn) { try { await openMic(); } catch (e) { alertBox(`Micro indisponible : ${(e as Error).message}`); } }
});
($('gain') as HTMLInputElement).value = String(micGain);
$('gain').addEventListener('input', (e) => { micGain = Number((e.target as HTMLInputElement).value); localStorage.setItem('muppet.gain', String(micGain)); });
navigator.mediaDevices?.addEventListener?.('devicechange', () => { void listMics(); });
void listMics();
$('demo').addEventListener('click', () => { demo = !demo; if (demo && micOn) toggleMic(); refreshTalkButtons(); });
$('bones').addEventListener('click', () => { const v = !muppet.skeleton.visible; muppet.skeleton.visible = muppet.joints.visible = v; $('bones').classList.toggle('on', v); });
$('auto').addEventListener('click', releaseAll);
$('slack').addEventListener('change', (e) => muppet.setSlack(Number((e.target as HTMLInputElement).value)));
function refreshTalkButtons() { $('mic').classList.toggle('on', micOn); $('demo').classList.toggle('on', demo); }
function refreshManual() {
  const parts = [manualHand[0] && 'bras droit', manualHand[1] && 'bras gauche', manualHead && 'tête'].filter(Boolean);
  $('manual').textContent = parts.length ? `Manuel : ${parts.join(', ')}` : 'Tout en automatique';
  $('auto').toggleAttribute('disabled', !parts.length);
}
window.addEventListener('keydown', (e) => {
  const em = EMOTIONS.find((x) => x.key === e.key); if (em) setEmotion(em.id);
  if (e.key === 'Escape') releaseAll();
  if (e.key === ' ') { demo = !demo; refreshTalkButtons(); e.preventDefault(); }
});

function resize() {
  const el = $('stage'); const w = el.clientWidth, h = el.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 38 : 30;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------- boucle ----------
const meter = $('meter') as HTMLDivElement;
let last = performance.now() / 1000, talkAvg = 0, blinkAt = 2, blinkUntil = 0;
// mode capture (tests) : ?t=1.3&emo=joie&talk=0.6 fige l'horloge
const qs = new URLSearchParams(location.search);
function frame(t: number, dt: number) {
  const lv = qs.has('talk') ? Number(qs.get('talk')) : speechLevel(t);
  talkAvg += (lv - talkAvg) * (1 - Math.exp(-3 * dt));
  meter.style.width = `${Math.round(lv * 100)}%`;
  emotionPose(emotion, tgt, t, Math.min(1, talkAvg * 2.2));
  tgt.open = Math.max(tgt.open, lv * 0.95);
  if (t > blinkAt) { blinkUntil = t + 0.13; blinkAt = t + 2.5 + Math.random() * 3.5; }
  if (t < blinkUntil) tgt.lid = 1;
  for (let i = 0; i < 2; i++) if (manualHand[i]) { tgt.hands[i].pos.copy(manualHand[i]!); tgt.hands[i].curl = 0.3; }
  if (manualHead) { tgt.headTurn += -manualHead.x; tgt.headTilt += manualHead.y; tgt.lookX -= manualHead.x * 0.4; }
  blendPose(cur, tgt, dt);
  muppet.update(cur, dt, t);
  controls.update();
  renderer.render(scene, camera);
}

setPower((qs.get('power') as PowerId) ?? 'FRA');
setEmotion((qs.get('emo') as Emotion) ?? 'neutre');
refreshManual(); refreshTalkButtons(); resize();
if (qs.has('t')) {
  // pose figée pour les captures : on laisse la pose converger puis on rend une image
  const T = Number(qs.get('t'));
  if (qs.has('cam')) { const [x, y, z] = qs.get('cam')!.split(',').map(Number); camera.position.set(x, y, z); }
  if (qs.has('slack')) muppet.setSlack(Number(qs.get('slack')));
  if (qs.has('bones')) muppet.skeleton.visible = muppet.joints.visible = true;
  for (let i = 0; i < 180; i++) frame(T - 3 + i / 60, 1 / 60);
  (window as unknown as { __ready: boolean }).__ready = true;
} else {
  renderer.setAnimationLoop(() => {
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, now - last); last = now;
    frame(now, dt);
  });
}
// accès console pour le débogage
(window as unknown as { __muppet: unknown }).__muppet = { muppet, camera, cur };
