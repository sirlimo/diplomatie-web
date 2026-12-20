import { useEffect, useRef, useState } from 'react';
import {
  EMOTES, POWERS, PALACE_FLOORS, PALACE_ITEMS, PALACE_WALLS, PALACE_XZ, POWER_INFO, PROV, adjustmentCounts, canReachProvince, locName, phaseLabel, provOf, provinceAt, zoneOwner,
  type Avatar, type FeedItem, type Order, type PalaceConfig, type PalaceItem, type PhaseRecord, type Power, type PresencePayload,
} from '@diplo/shared';
import { call, socket, type GameView, type Me } from './api';
import { Board3D, type ArrowSpec } from './three/Board3D';
import type { SeqScene } from './three/sequence';
import { canConvoyUnit, clickProvince, emptyEditor, highlights, setOrder, type Editor } from './orderEditor';
import { HistoryTab, JournalTab, OrdersTab, PowersTab, SeatPicker } from './panels/OrderPanels';
import { DiplomacyPanel } from './panels/DiplomacyPanel';
import { VoiceWidget } from './panels/VoiceWidget';
import { OpeningAssistant, PhaseTip } from './panels/Guide';
import { local } from './localDiplomat';
import { voice } from './voice';
import { PressConference } from './panels/PressConference';
import { pressVoice } from './pressVoice';
import { defaultPuppet } from './carton/puppet';
import type { PuppetCfg } from '@diplo/shared';

type Tab = 'orders' | 'powers' | 'journal' | 'history';
type ViewMode = 'orders' | 'diplomat';
interface Toast { id: number; text: string; kind?: string }

export function GameScreen({ id, code, me }: { id: string; code?: string; me: Me | null; onLogin: () => void }) {
  const [game, setGame] = useState<GameView | null>(null);
  const [err, setErr] = useState('');
  const [anim, setAnim] = useState<{ record: PhaseRecord; key: number } | null>(null);
  const [animScene, setAnimScene] = useState<{ i: number; n: number; scene: SeqScene; turn: number | null } | null>(null);
  const [studio, setStudio] = useState(false);
  const [pressOn, setPressOn] = useState(() => localStorage.getItem('press.on') !== '0');
  const rosterRef = useRef<PresencePayload['roster']>([]);
  /** prises de parole terminées (clic sur « J'ai fini »), et depuis quand on attend chacune */
  const pressDone = useRef(new Set<string>());
  const pressWait = useRef(new Map<string, number>());
  const [, bump] = useState(0);
  const [draft, setDraft] = useState<Order[]>([]);
  const [editor, setEditor] = useState<Editor>(emptyEditor);
  const [hover, setHover] = useState<string | null>(null);
  const [sbTool, setSbTool] = useState<'orders' | 'A' | 'F' | 'remove' | 'center'>('orders');
  const [tab, setTab] = useState<Tab>('orders');
  const [replay, setReplay] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [mode, setModeRaw] = useState<ViewMode>('orders');
  const [clouds, setClouds] = useState(0);
  const modeRef = useRef<ViewMode>('orders');
  const switching = useRef(false);
  /** Change de mode derrière un rideau de nuages : on bascule quand ils couvrent l'écran. */
  const setMode = (next: ViewMode | ((m: ViewMode) => ViewMode)) => {
    const m = typeof next === 'function' ? next(modeRef.current) : next;
    if (m === modeRef.current || switching.current) return;
    switching.current = true;
    setClouds(Date.now());
    setTimeout(() => { modeRef.current = m; setModeRaw(m); }, 420);
    setTimeout(() => { switching.current = false; setClouds(0); }, 1250);
  };
  const [presence, setPresence] = useState<PresencePayload>({ avatars: [], palaceCounts: {} });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [knocks, setKnocks] = useState<{ from: Power; name: string }[]>([]);
  const [blocked, setBlocked] = useState<Power | null>(null);
  const blockedAsked = useRef<Power | null>(null);
  const animQueue = useRef<PhaseRecord[]>([]);
  const animBusy = useRef(false);
  const orderKeys = useRef<(e: KeyboardEvent) => void>(() => {});
  const [palacePrompt, setPalacePrompt] = useState<Power | null>(null);
  const [cinema, setCinema] = useState<number | null>(null);
  const [micOn, setMicOn] = useState(false);
  const phaseKey = useRef('');
  const lastPlace = useRef<string>('');
  const myPowerRef = useRef<Power | null>(null);
  myPowerRef.current = game?.myPower ?? null;

  const toast = (text: string, kind?: string) => {
    const t = { id: Math.random(), text, kind };
    setToasts((l) => [...l.slice(-3), t]);
    setTimeout(() => setToasts((l) => l.filter((x) => x !== t)), 6000);
  };

  useEffect(() => {
    local.ready = false;
    lastPlace.current = '';
    const watch = () => call<{ game: GameView }>('game:watch', id).then((r) => setGame(r.game)).catch((e) => setErr(e.message));
    const onState = (g: GameView) => { if (g.id === id) setGame(g); };
    const onResolved = (e: { gameId: string; record: PhaseRecord }) => {
      if (e.gameId !== id) return;
      setReplay(null);
      setCinema(null);
      // les phases résolues coup sur coup (ex. automne puis hiver joué par les bots) passent l'une après l'autre
      if (animBusy.current) animQueue.current.push(e.record);
      else { animBusy.current = true; setAnim({ record: e.record, key: Date.now() }); }
    };
    const onPresence = (p: PresencePayload) => {
      setPresence(p);
      rosterRef.current = p.roster ?? [];
      const mine = p.avatars.find((a) => a.sid === socket.id);
      voice.update(p.avatars, socket.id ?? '', p.roster);
      if (mine && (!local.ready || mine.place !== lastPlace.current)) {
        local.x = mine.x; local.z = mine.z; local.rot = mine.rot; local.place = mine.place; local.y = 0; local.vy = 0;
        local.ready = true;
        lastPlace.current = mine.place;
      }
    };
    const onBlocked = (b: { owner: Power; x: number; z: number }) => {
      // rare : le serveur a refusé un pas que l'écran croyait permis
      local.x = b.x; local.z = b.z;
      setBlocked(b.owner);
    };
    const onTeleport = (t: { x: number; z: number; reason: string; flight?: { fx: number; fz: number } }) => {
      if (t.flight) local.flight = { fx: t.flight.fx, fz: t.flight.fz, tx: t.x, tz: t.z, start: performance.now() };
      local.x = t.flight ? t.flight.fx : t.x; local.z = t.flight ? t.flight.fz : t.z; local.y = 0; local.vy = 0;
      toast(t.reason);
    };
    const onFeed = (f: { gameId: string; item: FeedItem }) => {
      if (f.gameId !== id) return;
      if (f.item.to && !(myPowerRef.current && f.item.to.includes(myPowerRef.current))) return;
      toast(f.item.text, f.item.kind);
    };
    const onKnock = (k: { from: Power; name: string }) => setKnocks((l) => [...l.filter((x) => x.from !== k.from), k]);
    const onAnswered = (a: { owner: Power; visitor: Power; accept: boolean }) => {
      if (myPowerRef.current && a.visitor === myPowerRef.current) {
        toast(a.accept ? `🚪 ${POWER_INFO[a.owner].name} t'ouvre sa porte.` : `🚫 ${POWER_INFO[a.owner].name} refuse de te recevoir.`);
      }
    };
    socket.on('game:state', onState);
    socket.on('phase:resolved', onResolved);
    socket.on('presence', onPresence);
    socket.on('avatar:blocked', onBlocked);
    socket.on('avatar:teleport', onTeleport);
    socket.on('social:feed', onFeed);
    socket.on('space:knock', onKnock);
    socket.on('space:answered', onAnswered);
    const onPressDone = (d: { gameId: string; key: string }) => { if (d.gameId === id) { pressDone.current.add(d.key); bump((n) => n + 1); } };
    socket.on('press:done', onPressDone);
    socket.on('connect', watch);
    if (socket.connected) watch();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      socket.off('game:state', onState); socket.off('phase:resolved', onResolved); socket.off('presence', onPresence);
      socket.off('avatar:blocked', onBlocked); socket.off('avatar:teleport', onTeleport); socket.off('social:feed', onFeed);
      socket.off('space:knock', onKnock); socket.off('space:answered', onAnswered); socket.off('press:done', onPressDone); socket.off('connect', watch);
      clearInterval(t);
    };
  }, [id]);

  useEffect(() => {
    const f = () => setMicOn(voice.enabled);
    voice.listeners.add(f);
    return () => { voice.listeners.delete(f); voice.disable(); };
  }, []);

  // Nouvelle phase : reprendre les ordres enregistrés sur le serveur
  useEffect(() => {
    if (!game) return;
    const k = `${game.state.season}${game.state.year}${game.state.phase}${game.status}${game.myPower}`;
    if (k !== phaseKey.current) {
      phaseKey.current = k;
      setDraft(game.myOrders);
      setEditor(emptyEditor);
    }
  }, [game]);

  // Personnage en carton : proposé dès qu'on a une puissance et pas encore de personnage
  const later = (g: GameView) => `puppet.later.${g.id}${g.options?.sandbox ? '' : `.${g.myPower}`}`;
  useEffect(() => {
    if (!game?.myPower || game.puppets?.[game.myPower] || sessionStorage.getItem(later(game))) return;
    setStudio(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.myPower, !!game?.puppets?.[game?.myPower ?? 'FRA']]);
  useEffect(() => {
    if (!studio) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== 'carton:save') return;
      call('puppet:save', { id, puppet: e.data.puppet }).then(() => { setStudio(false); toast('🎭 Ton négociateur en carton est prêt !'); }).catch((er) => toast(er.message));
    };
    addEventListener('message', onMsg);
    return () => removeEventListener('message', onMsg);
  }, [studio, id]);

  // Raccourcis : Tab bascule de mode, 1–8 = émotes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      if (e.key === 'Tab' && game?.myPower && game.status !== 'lobby') { e.preventDefault(); setMode((m) => (m === 'orders' ? 'diplomat' : 'orders')); }
      if (mode === 'diplomat' && /^[1-8]$/.test(e.key)) socket.emit('avatar:emote', { kind: EMOTES[+e.key - 1].kind });
      if (mode === 'orders') orderKeys.current(e);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [mode, game?.myPower, game?.status]);

  if (err) return <div className="splash">{err} · <a href="#">Retour</a></div>;
  if (!game) return <div className="splash"><div className="spinner" />Chargement de la partie…</div>;

  const my = game.myPower;
  const state = game.state;
  const isReady = !!my && game.ready.includes(my);
  const canOrder = game.status === 'active' && !!my && game.toAct.includes(my) && replay === null && cinema === null;
  const delta = my ? adjustmentCounts(state)[my] : 0;
  const myAvatar = presence.avatars.find((a) => a.sid === socket.id);
  const inPalace = myAvatar && myAvatar.place !== 'map' ? (myAvatar.place.split(':')[1] as Power) : null;
  const canDiplomat = !!my && game.status !== 'lobby';
  // pendant la résolution, tout le monde regarde la carte (et la conférence de presse)
  const effMode: ViewMode = canDiplomat && cinema === null && !anim ? mode : 'orders';
  const puppetOf = (p: Power): PuppetCfg => game.puppets?.[p] ?? defaultPuppet(p, game.id);
  // au bac à sable, toutes les puissances parlent comme des bots
  const humans = game.options?.sandbox ? [] : POWERS.filter((p) => game.seats[p] && !game.seats[p]!.bot);
  const names = Object.fromEntries(POWERS.map((p) => [p, game.seats[p] && !game.seats[p]!.bot ? game.seats[p]!.name : undefined])) as Partial<Record<Power, string>>;
  const showPress = !!anim && cinema === null && !!animScene?.scene.press && animScene.turn !== null;
  // joueurs connectés : eux parlent dans leur micro ; un joueur absent est remplacé par sa petite phrase lue
  const online = new Set((presence.roster ?? []).map((r) => r.power));
  const liveHumans = humans.filter((p) => online.has(p));
  const pressKey = (scene: number, turn: number, p: Power) => `${anim?.record.name}|${scene}|${turn}|${p}`;
  /** La prise de parole continue tant qu'un bot n'a pas fini sa phrase, ou qu'un joueur n'a pas cliqué « J'ai fini » (2 min au plus). */
  const pressHold = (scene: number, turn: number, powers: Power[]) => {
    const k = pressKey(scene, turn, 'X' as Power);
    const since = pressWait.current.get(k) ?? Date.now();
    pressWait.current.set(k, since);
    if (Date.now() - since > 120000) return false;
    const liveNow = new Set((rosterRef.current ?? []).map((r) => r.power));
    return powers.some((p) => (humans.includes(p) && liveNow.has(p) ? !pressDone.current.has(pressKey(scene, turn, p)) : pressVoice.busy(p)));
  };
  const speakingHumans = () => new Set((rosterRef.current ?? []).filter((r) => r.speaking).map((r) => r.power));

  const push = (orders: Order[], ready = false) => {
    setDraft(orders);
    if (my) call('orders:submit', { id, orders, ready }).catch((e) => toast(e.message));
  };

  const sandbox = !!game.options?.sandbox && game.status === 'active';
  const onClick = (prov: string) => {
    if (sandbox && my && sbTool !== 'orders' && replay === null) {
      const edit = sbTool === 'remove' ? { action: 'remove', prov }
        : sbTool === 'center' ? { action: 'center', prov, owner: state.centers[prov] === my ? null : my }
        : { action: 'place', prov, power: my, type: sbTool };
      call('sandbox:edit', { id, edit }).catch((e) => toast(e.message));
      return;
    }
    if (!canOrder || !my) return;
    const r = clickProvince(state, my, editor, prov, delta);
    setEditor(r.editor);
    if (r.order) push(setOrder(draft, r.order));
  };

  /** Clic droit sur une unité, avec une de ses unités sélectionnée : soutien rapide.
   *  Si l'unité soutenue est à soi et a déjà un ordre d'avancer, on soutient ce mouvement. */
  const onRightClick = (prov: string) => {
    if (!canOrder || !my || state.phase !== 'M' || !editor.sel) return;
    const u = state.units.find((x) => x.loc === editor.sel);
    const target = state.units.find((x) => provOf(x.loc) === prov);
    if (!u || !target || target === u) return;
    const planned = draft.find((o) => o.type === 'M' && provOf(o.loc) === prov);
    const to = planned && planned.type === 'M' ? provOf(planned.to) : undefined;
    const dest = to ?? prov;
    if (!canReachProvince(u.type, u.loc, dest)) {
      toast(`${u.type === 'A' ? "L'armée" : 'La flotte'} de ${locName(u.loc)} ne peut pas soutenir vers ${PROV[dest].name} (pas adjacente).`);
      return;
    }
    push(setOrder(draft, to ? { type: 'S', loc: u.loc, target: prov, to } : { type: 'S', loc: u.loc, target: prov }));
    setEditor(emptyEditor);
  };

  const selUnit = state.phase === 'M' && editor.sel ? state.units.find((u) => u.loc === editor.sel) : undefined;
  const canConvoy = canConvoyUnit(selUnit);
  // Raccourcis de la vue Ordres : T tenir, A avancer, S soutenir, C convoyer, Échap annuler
  orderKeys.current = (e) => {
    if (e.key === 'Escape') { setEditor(emptyEditor); return; }
    if (!canOrder || !selUnit) return;
    const k = e.key.toLowerCase();
    if (k === 't' || k === 'h') { push(setOrder(draft, { type: 'H', loc: selUnit.loc })); setEditor(emptyEditor); }
    else if (k === 'a' || k === 'm') setEditor({ sel: selUnit.loc, mode: 'move' });
    else if (k === 'backspace') setEditor({ sel: selUnit.loc, mode: 'choose' });
    else if (k === 's') setEditor({ sel: selUnit.loc, mode: 'support' });
    else if (k === 'c' && canConvoy) setEditor({ sel: selUnit.loc, mode: 'convoy' });
  };
  const stepHint = !selUnit || editor.mode === 'choose' ? '' : editor.mode === 'move'
    ? 'Clique une case éclairée pour y aller.'
    : editor.mode === 'support'
      ? (editor.supTarget ? `Soutien à ${PROV[editor.supTarget].name} : clique où elle va, ou l'unité elle-même pour la soutenir sur place.` : 'Clique l\'unité à soutenir.')
      : (editor.supTarget ? 'Clique la côte où débarquer l\'armée.' : 'Clique l\'armée à transporter.');
  // unités à qui il manque encore un ordre (halo animé sur la carte)
  const pending = canOrder && my && !isReady && replay === null
    ? state.phase === 'M'
      ? state.units.filter((u) => u.power === my && !draft.some((o) => o.type !== 'W' && provOf(o.loc) === provOf(u.loc))).map((u) => u.loc)
      : state.phase === 'R'
        ? state.dislodged.filter((d) => d.unit.power === my && !draft.some((o) => o.type !== 'W' && provOf(o.loc) === provOf(d.unit.loc))).map((d) => d.unit.loc)
        : []
    : [];
  const holdNow = () => { if (selUnit) { push(setOrder(draft, { type: 'H', loc: selUnit.loc })); setEditor(emptyEditor); } };
  const unitMenu = effMode === 'orders' && canOrder && selUnit ? {
    loc: selUnit.loc, type: selUnit.type,
    node: editor.mode === 'choose' ? (
      <div className="unit-menu" onPointerDown={(e) => e.stopPropagation()}>
        <div className="unit-menu-head">{selUnit.type === 'A' ? '🪖 Armée' : '⚓ Flotte'} · {locName(selUnit.loc)}</div>
        <button onClick={holdNow}>🛡 Tenir <kbd>T</kbd></button>
        <button onClick={() => setEditor({ sel: selUnit.loc, mode: 'move' })}>➜ Avancer <kbd>A</kbd></button>
        <button onClick={() => setEditor({ sel: selUnit.loc, mode: 'support' })}>🤝 Soutenir <kbd>S</kbd></button>
        {canConvoy && <button onClick={() => setEditor({ sel: selUnit.loc, mode: 'convoy' })}>⛵ Convoyer <kbd>C</kbd></button>}
        <button className="ghost" onClick={() => setEditor(emptyEditor)}>Annuler <kbd>Échap</kbd></button>
      </div>
    ) : null,
  } : undefined;
  // une fois l'action choisie, le menu quitte l'unité pour laisser voir la carte : simple bandeau en bas
  const stepBanner = unitMenu && selUnit && editor.mode !== 'choose' ? (
    <div className="step-banner" onPointerDown={(e) => e.stopPropagation()}>
      <strong>{editor.mode === 'move' ? '➜ Avancer' : editor.mode === 'support' ? '🤝 Soutenir' : '⛵ Convoyer'} · {locName(selUnit.loc)}</strong>
      <span>{stepHint}</span>
      <button className="ghost" onClick={() => setEditor({ sel: selUnit.loc, mode: 'choose' })}>← Retour</button>
      <button className="ghost" onClick={() => setEditor(emptyEditor)}>Annuler</button>
    </div>
  ) : null;

  const onPalaceClick = (p: Power) => {
    if (effMode !== 'diplomat' || !my) return;
    const [px, pz] = PALACE_XZ[p];
    if (Math.hypot(local.x - px, local.z - pz) > 2.5) {
      toast(`Approche ton diplomate du palais de ${POWER_INFO[p].name} (ZQSD) pour y entrer.`);
      return;
    }
    const allowed = p === my || game.social?.spaces[p]?.allowed.includes(my);
    if (allowed) call('palace:enter', { owner: p }).catch((e) => toast(e.message));
    else setPalacePrompt(p);
  };

  const startCinema = () => {
    if (!game.history.length) return;
    setReplay(null);
    animQueue.current = []; animBusy.current = true;
    setCinema(0);
    setAnim({ record: game.history[0], key: Date.now() });
  };
  const onAnimDone = () => {
    if (cinema !== null) {
      const next = cinema + 1;
      if (next < game.history.length) {
        setTimeout(() => { setCinema(next); setAnim({ record: game.history[next], key: Date.now() }); }, 900);
      } else { setCinema(null); setAnim(null); animBusy.current = false; }
      return;
    }
    const next = animQueue.current.shift();
    if (next) { setAnim({ record: next, key: Date.now() }); return; }
    animBusy.current = false;
    setAnim(null);
    setAnimScene(null);
  };

  const replayRecord = replay !== null ? game.history[replay] : null;
  const shownState = replayRecord ? replayRecord.state : state;
  const arrows: ArrowSpec[] = replayRecord
    ? replayRecord.orders.map((o) => ({ order: o.order, power: o.power, result: o.result, unitType: o.unitType }))
    : my ? draft.map((o) => {
      const loc = 'loc' in o ? o.loc.split('/')[0] : '';
      const u = state.units.find((x) => x.loc.split('/')[0] === loc) ?? state.dislodged.find((d) => d.unit.loc.split('/')[0] === loc)?.unit;
      return { order: o, power: my, unitType: o.type === 'B' ? o.unit : u?.type };
    }) : [];
  const hl = canOrder && my && effMode === 'orders' ? highlights(state, my, editor) : [];
  // aperçu : flèche en pointillés vers la case survolée
  if (canOrder && my && editor.sel && editor.mode === 'move' && hover && hl.includes(hover) && hover !== provOf(editor.sel) && (state.phase === 'M' || state.phase === 'R')) {
    const u = state.units.find((x) => x.loc === editor.sel) ?? state.dislodged.find((d) => d.unit.loc === editor.sel)?.unit;
    if (u) arrows.push({ order: { type: 'M', loc: u.loc, to: hover }, power: my, unitType: u.type, preview: true });
  }
  const timeLeft = game.deadlineAt ? Math.max(0, game.deadlineAt - now) : null;
  const closed = Object.fromEntries(Object.entries(game.social?.spaces ?? {}).map(([p, r]) => [p, r.closed])) as Partial<Record<Power, boolean>>;

  // Collisions côté écran : on s'arrête net devant un espace fermé, sans aller-retour avec le serveur.
  local.canEnter = (x, z) => {
    if (!my || local.place !== 'map') return true;
    const prov = provinceAt(x, z);
    const owner = prov ? zoneOwner(state, prov) : null;
    if (!owner || owner === my) return true;
    const rules = game.social?.spaces[owner];
    return !rules?.closed || rules.allowed.includes(my);
  };
  local.onBlocked = (x, z) => {
    const prov = provinceAt(x, z);
    const owner = prov ? zoneOwner(state, prov) : null;
    if (owner && blockedAsked.current !== owner) { blockedAsked.current = owner; setBlocked(owner); }
  };
  return (
    <div className={`game mode-${effMode}`}>
      {clouds > 0 && <div key={clouds} className="clouds" aria-hidden><i /><i /><i /><i /><i /><i /></div>}
      <div className="board">
        <Board3D
          state={shownState}
          arrows={anim || effMode === 'diplomat' ? [] : arrows}
          highlights={anim ? [] : hl}
          selected={effMode === 'orders' ? editor.sel : undefined}
          focus={effMode === 'orders' && canOrder && !!editor.sel && (state.phase === 'M' || state.phase === 'R')}
          unitMenu={unitMenu}
          pending={pending}
          onProvinceClick={onClick}
          onProvinceRightClick={onRightClick}
          onHover={setHover}
          anim={anim}
          onAnimDone={onAnimDone}
          onAnimScene={setAnimScene}
          mode={effMode}
          cinematic={cinema !== null}
          avatars={presence.avatars}
          mySid={socket.id}
          palaces={game.social?.palaces}
          closed={closed}
          pigeons={game.social?.pigeons}
          palaceCounts={presence.palaceCounts}
          onPalaceClick={onPalaceClick}
          onExitPalace={() => call('palace:exit').catch(() => {})}
          palaceEdit={inPalace && inPalace === my ? palaceEditHandlers(game, my) : undefined}
          puppets={puppetOf}
          press={{ on: pressOn, humans }}
          pressHold={pressHold}
        />
      </div>

      <header className="topbar">
        <a className="back" href="#" title="Retour au salon">‹</a>
        <div className="title">
          <strong>{game.name}</strong>
          <span>{replayRecord ? `Historique · ${phaseLabel(replayRecord.state)}` : phaseLabel(state)}</span>
        </div>
        {canDiplomat && (
          <div className="mode-switch" title="Touche Tab pour basculer">
            <button className={effMode === 'orders' ? 'on' : ''} onClick={() => setMode('orders')}>🗺️ Ordres</button>
            <button className={effMode === 'diplomat' ? 'on' : ''} onClick={() => setMode('diplomat')}>🎩 Diplomate</button>
          </div>
        )}
        <div className="spacer" />
        {timeLeft !== null && game.status === 'active' && <div className={`chip timer ${timeLeft < 60000 ? 'urgent' : ''}`}>⏱ {fmt(timeLeft)}</div>}
        {game.deadline.mode === 'none' && game.status === 'active' && <div className="chip calm">⏳ Sans limite</div>}
        {my && <button className="chip studio-btn" title="Créer ou modifier ton personnage en carton" onClick={() => setStudio(true)}>🎭 Mon personnage</button>}
        {my ? <div className="chip power" style={{ ['--c' as string]: POWER_INFO[my].color }}><span className="dot" />{POWER_INFO[my].name}</div> : <div className="chip">👁 Spectateur</div>}
      </header>

      {stepBanner}
      {anim && <div className="resolving">{cinema !== null ? '🎬 ' : '⚔️ '}{phaseLabel(anim.record.state)}{animScene && cinema === null ? ` · ${animScene.i + 1}/${animScene.n}` : ''}</div>}
      {anim && cinema === null && (
        <div className="seq-caption">
          {animScene ? (
            <>
              <strong>{animScene.scene.title}</strong>
              {animScene.scene.lines.map((l, i) => (
                <span key={i} className={l.ok ? 'ok' : 'ko'}><i style={{ background: POWER_INFO[l.power].color }} />{l.text}</span>
              ))}
            </>
          ) : <strong>Rien ne bouge ce tour-ci.</strong>}
          <div className="row-end">
            <button className="btn ghost" title="Conférences de presse après chaque mouvement (s'applique au prochain tour)"
              onClick={() => { const v = !pressOn; setPressOn(v); localStorage.setItem('press.on', v ? '1' : '0'); }}>🎤 Presse : {pressOn ? 'oui' : 'non'}</button>
            <button className="btn ghost" onClick={() => { setAnimScene(null); onAnimDone(); }}>Passer ⏭</button>
          </div>
        </div>
      )}
      {showPress && animScene && (
        <PressConference scene={animScene.scene} turn={animScene.turn!} puppets={puppetOf} humans={liveHumans} names={names} my={my} speakingHumans={speakingHumans}
          done={(p) => pressDone.current.has(pressKey(animScene.i, animScene.turn!, p))}
          onDone={() => my && socket.emit('press:done', { key: pressKey(animScene.i, animScene.turn!, my) })} />
      )}
      {studio && my && (
        <div className="studio-bg">
          <div className="studio">
            <div className="studio-head">
              <h2>🎭 Fais ton négociateur en carton · {POWER_INFO[my].name}</h2>
              <button className="btn ghost" onClick={() => { sessionStorage.setItem(later(game), '1'); setStudio(false); }}>{game.puppets?.[my] ? 'Fermer' : 'Plus tard'}</button>
            </div>
            <iframe title="Atelier du personnage" src={studioUrl(my, game.puppets?.[my])} allow="microphone" />
          </div>
        </div>
      )}
      {cinema !== null && <button className="btn ghost cinema-stop" onClick={() => { setCinema(null); setAnim(null); animBusy.current = false; animQueue.current = []; }}>Arrêter le replay</button>}
      {hover && effMode === 'orders' && (
        <div className="hover-tip">{PROV[hover].name}{PROV[hover].sc ? ' ★' : ''}{state.centers[hover] ? ` · ${POWER_INFO[state.centers[hover]].name}` : ''}</div>
      )}

      {game.status === 'lobby' && <SeatPicker game={game} me={me} code={code} />}
      {game.status === 'finished' && game.result && (
        <div className="banner">
          {game.result.winner ? `👑 Victoire de ${POWER_INFO[game.result.winner].name} !` : `🤝 Nul entre ${game.result.draw?.map((p) => POWER_INFO[p].name).join(', ')}`}
        </div>
      )}

      {game.status !== 'lobby' && effMode === 'orders' && (
        <aside className="panel">
          <nav className="tabs">
            {(['orders', 'powers', 'journal', 'history'] as Tab[]).map((t) => (
              <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {{ orders: '⚔️ Ordres', powers: '👑 Puissances', journal: '📰 Journal', history: '⏪ Historique' }[t]}
              </button>
            ))}
          </nav>
          <div className="panel-body">
            {tab === 'orders' && (
              <OrdersTab
                game={game} draft={draft} editor={editor} setEditor={setEditor} canOrder={canOrder} isReady={isReady} delta={delta}
                onRemove={(i) => push(draft.filter((_, j) => j !== i))}
                onOrder={(o) => { push(setOrder(draft, o)); setEditor(emptyEditor); }}
                onReady={(r) => push(draft, r)}
              />
            )}
            {tab === 'powers' && <PowersTab game={game} />}
            {tab === 'journal' && <JournalTab game={game} />}
            {tab === 'history' && (
              <HistoryTab game={game} replay={replay} setReplay={setReplay}
                onPlay={(i) => { setReplay(i); setAnim({ record: game.history[i], key: Date.now() }); }} onCinematic={startCinema} />
            )}
          </div>
        </aside>
      )}

      {effMode === 'diplomat' && (
        <aside className="panel">
          <div className="panel-head">
            {inPalace ? <><span>🏛️</span><strong>{game.social?.palaces[inPalace]?.name}</strong></> : <><span>🎩</span><strong>Chancellerie</strong></>}
          </div>
          <div className="panel-body">
            {inPalace && inPalace === my && <PalaceEditor game={game} my={my} />}
            {inPalace && <button className="btn wide ghost" onClick={() => call('palace:exit')}>🚪 Sortir du palais</button>}
            <DiplomacyPanel game={game} toast={toast} />
          </div>
        </aside>
      )}

      {effMode === 'diplomat' && (
        <div className="dock">
          <div className="dock-row">

            <div className="emotes">
              {EMOTES.map((e, i) => (
                <button key={e.kind} title={`${e.label} (${i + 1})`} onClick={() => socket.emit('avatar:emote', { kind: e.kind })}>{e.icon}</button>
              ))}
            </div>
          </div>
          {!inPalace && <NearPalace onEnter={onPalaceClick} />}
          <p className="dock-hint">ZQSD ou flèches pour marcher (Maj pour courir) · Espace pour sauter · clic sur un palais proche pour y entrer · Tab ou 🗺️ Ordres pour revenir à la carte</p>
        </div>
      )}

      {sandbox && effMode === 'orders' && replay === null && (
        <div className="sandbox-bar">
          <div className="row">
            <span className="lbl">Bac à sable · je joue</span>
            {POWERS.map((p) => (
              <button key={p} className={`pw ${my === p ? 'on' : ''}`} title={POWER_INFO[p].name} style={{ background: POWER_INFO[p].color }}
                onClick={() => { setEditor(emptyEditor); call('sandbox:as', { id, power: p }).catch((e) => toast(e.message)); }} />
            ))}
          </div>
          <div className="row">
            <span className="lbl">Clic sur la carte</span>
            {([['orders', '🎯 Ordres'], ['A', '🪖 Poser armée'], ['F', '⚓ Poser flotte'], ['remove', '🗑 Retirer'], ['center', '🚩 Centre']] as const).map(([t, l]) => (
              <button key={t} className={sbTool === t ? 'on' : ''} onClick={() => { setSbTool(t); setEditor(emptyEditor); }}>{l}</button>
            ))}
            <button className="go" onClick={() => call('sandbox:resolve', { id }).catch((e) => toast(e.message))}>⏭ Résoudre la phase</button>
          </div>
        </div>
      )}

      {canDiplomat && <VoiceWidget toast={toast} />}
      {my && effMode === 'orders' && !anim && (
        <OpeningAssistant gameId={id} state={state} my={my} canOrder={canOrder && !isReady}
          onApply={(orders) => { push(orders); setEditor(emptyEditor); }} />
      )}
      <PhaseTip state={state} my={my} canOrder={canOrder} hidden={!!anim || replay !== null || cinema !== null || game.status !== 'active'} />

      <div className="toasts">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.kind ?? ''}`}>{t.text}</div>)}
      </div>

      {knocks.map((k) => (
        <div key={k.from} className="prompt">
          <p>🚪 <strong>{POWER_INFO[k.from].name}</strong> ({k.name}) frappe à ta porte.</p>
          <div className="row-end">
            <button className="btn ghost" onClick={() => { call('space:answer', { visitor: k.from, accept: false }); setKnocks((l) => l.filter((x) => x !== k)); }}>Refuser</button>
            <button className="btn" onClick={() => { call('space:answer', { visitor: k.from, accept: true }); setKnocks((l) => l.filter((x) => x !== k)); }}>Faire entrer</button>
          </div>
        </div>
      ))}
      {(blocked || palacePrompt) && (
        <div className="prompt">
          <p>🔒 {blocked ? <>Les frontières de <strong>{POWER_INFO[blocked].name}</strong> sont fermées.</> : <>Le palais de <strong>{POWER_INFO[palacePrompt!].name}</strong> est privé.</>}</p>
          <div className="row-end">
            <button className="btn ghost" onClick={() => { setBlocked(null); setPalacePrompt(null); setTimeout(() => { blockedAsked.current = null; }, 4000); }}>Laisser tomber</button>
            <button className="btn" onClick={() => {
              const owner = (blocked ?? palacePrompt)!;
              call('space:knock', { owner }).then(() => toast(`Tu frappes à la porte de ${POWER_INFO[owner].name}…`)).catch((e) => toast(e.message));
              setBlocked(null); setPalacePrompt(null); setTimeout(() => { blockedAsked.current = null; }, 4000);
            }}>Frapper à la porte</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Adresse de l'atelier du personnage (banc d'essai en mode intégré), pré-rempli avec le personnage actuel. */
function studioUrl(power: Power, p?: PuppetCfg) {
  const q = new URLSearchParams({ embed: '1', power });
  if (p) { q.set('char', p.char); q.set('st', p.stickers.map((s) => [s.id, s.x.toFixed(1), s.y.toFixed(1), s.s.toFixed(2), s.r.toFixed(3)].join(':')).join(',')); }
  return `/carton.html?${q}`;
}

// ---------- palais : édition ----------
let placingKind: PalaceItem['kind'] | null = null;
const placingListeners = new Set<() => void>();
const setPlacing = (k: PalaceItem['kind'] | null) => { placingKind = k; placingListeners.forEach((f) => f()); };

function palaceEditHandlers(game: GameView, my: Power) {
  const cfg = game.social!.palaces[my];
  const save = (c: PalaceConfig) => call('palace:save', { config: c }).catch(() => {});
  return {
    editing: true,
    placing: placingKind,
    onPlace: (x: number, z: number) => {
      if (!placingKind) return;
      save({ ...cfg, items: [...cfg.items, { kind: placingKind, x, z, rot: Math.round(Math.random() * 3) * (Math.PI / 2) }] });
    },
    onRemove: (i: number) => save({ ...cfg, items: cfg.items.filter((_, j) => j !== i) }),
  };
}

function PalaceEditor({ game, my }: { game: GameView; my: Power }) {
  const cfg = game.social!.palaces[my];
  const [, force] = useState(0);
  const [name, setName] = useState(cfg.name);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    placingListeners.add(f);
    return () => { placingListeners.delete(f); setPlacing(null); };
  }, []);
  const save = (c: Partial<PalaceConfig>) => call('palace:save', { config: { ...cfg, ...c } });
  return (
    <div className="card palace-editor">
      <h4>🎨 Décorer mon palais</h4>
      <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={() => save({ name })} />
      <div className="swatches">
        {PALACE_WALLS.map((w) => <button key={w} className={cfg.wall === w ? 'on' : ''} style={{ background: w }} onClick={() => save({ wall: w })} title="Couleur des murs" />)}
      </div>
      <div className="seg small">
        {PALACE_FLOORS.map((f) => <button key={f} className={cfg.floor === f ? 'on' : ''} onClick={() => save({ floor: f })}>{f}</button>)}
      </div>
      <div className="catalog">
        {PALACE_ITEMS.map((it) => (
          <button key={it.kind} className={placingKind === it.kind ? 'on' : ''} onClick={() => setPlacing(placingKind === it.kind ? null : it.kind)} title={it.label}>
            <span>{it.icon}</span><small>{it.label}</small>
          </button>
        ))}
      </div>
      <p className="hint">{placingKind ? 'Clique sur le sol pour poser l\'objet.' : 'Choisis un objet puis clique au sol. Clique sur un objet posé pour le retirer.'}</p>
    </div>
  );
}

function NearPalace({ onEnter }: { onEnter: (p: Power) => void }) {
  const [near, setNear] = useState<Power | null>(null);
  useEffect(() => {
    const t = setInterval(() => {
      const p = (Object.keys(PALACE_XZ) as Power[]).find((k) => Math.hypot(local.x - PALACE_XZ[k][0], local.z - PALACE_XZ[k][1]) < 2.2);
      setNear(p ?? null);
    }, 300);
    return () => clearInterval(t);
  }, []);
  if (!near) return null;
  return <button className="btn" onClick={() => onEnter(near)}>🏛️ Entrer au palais de {POWER_INFO[near].name}</button>;
}

function Nearby({ avatars }: { avatars: Avatar[] }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const near = voice.nearby();
  if (!avatars.length) return null;
  return (
    <div className="nearby">
      {near.length ? <>À portée de voix : {near.map((a) => <span key={a.sid} className="chip mini" style={{ ['--c' as string]: POWER_INFO[a.power].color }}><span className="dot" />{a.name}{a.speaking ? ' 🔊' : ''}</span>)}</>
        : <span className="hint">Personne à portée de voix. Approche-toi d'un autre diplomate pour lui parler.</span>}
    </div>
  );
}

const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
