import { useEffect, useRef, useState } from 'react';
import {
  EMOTES, PALACE_FLOORS, PALACE_ITEMS, PALACE_WALLS, PALACE_XZ, POWER_INFO, PROV, adjustmentCounts, phaseLabel,
  type Avatar, type FeedItem, type Order, type PalaceConfig, type PalaceItem, type PhaseRecord, type Power, type PresencePayload,
} from '@diplo/shared';
import { call, socket, type GameView, type Me } from './api';
import { Board3D, type ArrowSpec } from './three/Board3D';
import { clickProvince, emptyEditor, highlights, setOrder, type Editor } from './orderEditor';
import { HistoryTab, JournalTab, OrdersTab, PowersTab, SeatPicker } from './panels/OrderPanels';
import { DiplomacyPanel } from './panels/DiplomacyPanel';
import { local } from './localDiplomat';
import { voice } from './voice';

type Tab = 'orders' | 'powers' | 'journal' | 'history';
type ViewMode = 'orders' | 'diplomat';
interface Toast { id: number; text: string; kind?: string }

export function GameScreen({ id, code, me }: { id: string; code?: string; me: Me | null; onLogin: () => void }) {
  const [game, setGame] = useState<GameView | null>(null);
  const [err, setErr] = useState('');
  const [anim, setAnim] = useState<{ record: PhaseRecord; key: number } | null>(null);
  const [draft, setDraft] = useState<Order[]>([]);
  const [editor, setEditor] = useState<Editor>(emptyEditor);
  const [hover, setHover] = useState<string | null>(null);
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
      setAnim({ record: e.record, key: Date.now() });
    };
    const onPresence = (p: PresencePayload) => {
      setPresence(p);
      const mine = p.avatars.find((a) => a.sid === socket.id);
      voice.update(p.avatars, socket.id ?? '');
      if (mine && (!local.ready || mine.place !== lastPlace.current)) {
        local.x = mine.x; local.z = mine.z; local.rot = mine.rot; local.place = mine.place; local.target = null;
        local.ready = true;
        lastPlace.current = mine.place;
      }
    };
    const onBlocked = (b: { owner: Power; x: number; z: number }) => {
      local.x = b.x; local.z = b.z; local.target = null;
      setBlocked(b.owner);
    };
    const onTeleport = (t: { x: number; z: number; reason: string }) => { local.x = t.x; local.z = t.z; local.target = null; toast(t.reason); };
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
    socket.on('connect', watch);
    if (socket.connected) watch();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      socket.off('game:state', onState); socket.off('phase:resolved', onResolved); socket.off('presence', onPresence);
      socket.off('avatar:blocked', onBlocked); socket.off('avatar:teleport', onTeleport); socket.off('social:feed', onFeed);
      socket.off('space:knock', onKnock); socket.off('space:answered', onAnswered); socket.off('connect', watch);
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
    const k = `${game.state.season}${game.state.year}${game.state.phase}${game.status}`;
    if (k !== phaseKey.current) {
      phaseKey.current = k;
      setDraft(game.myOrders);
      setEditor(emptyEditor);
    }
  }, [game]);

  // Raccourcis : Tab bascule de mode, 1–8 = émotes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      if (e.key === 'Tab' && game?.myPower && game.status !== 'lobby') { e.preventDefault(); setMode((m) => (m === 'orders' ? 'diplomat' : 'orders')); }
      if (mode === 'diplomat' && /^[1-8]$/.test(e.key)) socket.emit('avatar:emote', { kind: EMOTES[+e.key - 1].kind });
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
  const effMode: ViewMode = canDiplomat && cinema === null ? mode : 'orders';

  const push = (orders: Order[], ready = false) => {
    setDraft(orders);
    if (my) call('orders:submit', { id, orders, ready }).catch((e) => toast(e.message));
  };

  const onClick = (prov: string) => {
    if (!canOrder || !my) return;
    const r = clickProvince(state, my, editor, prov, delta);
    setEditor(r.editor);
    if (r.order) push(setOrder(draft, r.order));
  };

  const onPalaceClick = (p: Power) => {
    if (effMode !== 'diplomat' || !my) return;
    const [px, pz] = PALACE_XZ[p];
    if (Math.hypot(local.x - px, local.z - pz) > 2.5) {
      local.target = { x: px + 0.6, z: pz + 0.7 };
      toast(`Ton diplomate se rend au palais de ${POWER_INFO[p].name}. Clique encore une fois arrivé.`);
      return;
    }
    const allowed = p === my || game.social?.spaces[p]?.allowed.includes(my);
    if (allowed) call('palace:enter', { owner: p }).catch((e) => toast(e.message));
    else setPalacePrompt(p);
  };

  const startCinema = () => {
    if (!game.history.length) return;
    setReplay(null);
    setCinema(0);
    setAnim({ record: game.history[0], key: Date.now() });
  };
  const onAnimDone = () => {
    if (cinema !== null) {
      const next = cinema + 1;
      if (next < game.history.length) {
        setTimeout(() => { setCinema(next); setAnim({ record: game.history[next], key: Date.now() }); }, 900);
      } else { setCinema(null); setAnim(null); }
      return;
    }
    setAnim(null);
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
  const timeLeft = game.deadlineAt ? Math.max(0, game.deadlineAt - now) : null;
  const closed = Object.fromEntries(Object.entries(game.social?.spaces ?? {}).map(([p, r]) => [p, r.closed])) as Partial<Record<Power, boolean>>;

  return (
    <div className={`game mode-${effMode}`}>
      {clouds > 0 && <div key={clouds} className="clouds" aria-hidden><i /><i /><i /><i /><i /><i /></div>}
      <div className="board">
        <Board3D
          state={shownState}
          arrows={anim || effMode === 'diplomat' ? [] : arrows}
          highlights={anim ? [] : hl}
          selected={effMode === 'orders' ? editor.sel : undefined}
          onProvinceClick={onClick}
          onHover={setHover}
          anim={anim}
          onAnimDone={onAnimDone}
          mode={effMode}
          onZoomMode={canDiplomat && cinema === null ? setMode : undefined}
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
        />
      </div>

      <header className="topbar">
        <a className="back" href="#" title="Retour au salon">‹</a>
        <div className="title">
          <strong>{game.name}</strong>
          <span>{replayRecord ? `Historique · ${phaseLabel(replayRecord.state)}` : phaseLabel(state)}</span>
        </div>
        {canDiplomat && (
          <div className="mode-switch" title="Zoome sur la carte pour prendre ton diplomate, dézoome pour les ordres (ou touche Tab)">
            <button className={effMode === 'orders' ? 'on' : ''} onClick={() => setMode('orders')}>🗺️ Ordres</button>
            <button className={effMode === 'diplomat' ? 'on' : ''} onClick={() => setMode('diplomat')}>🎩 Diplomate</button>
          </div>
        )}
        <div className="spacer" />
        {timeLeft !== null && game.status === 'active' && <div className={`chip timer ${timeLeft < 60000 ? 'urgent' : ''}`}>⏱ {fmt(timeLeft)}</div>}
        {game.deadline.mode === 'none' && game.status === 'active' && <div className="chip calm">⏳ Sans limite</div>}
        {my ? <div className="chip power" style={{ ['--c' as string]: POWER_INFO[my].color }}><span className="dot" />{POWER_INFO[my].name}</div> : <div className="chip">👁 Spectateur</div>}
      </header>

      {anim && <div className="resolving">{cinema !== null ? '🎬 ' : '⚔️ '}{phaseLabel(anim.record.state)}</div>}
      {cinema !== null && <button className="btn ghost cinema-stop" onClick={() => { setCinema(null); setAnim(null); }}>Arrêter le replay</button>}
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
            <button className={`mic ${micOn ? 'on' : ''}`} onClick={() => (micOn ? voice.disable() : voice.enable().catch((e) => toast(`Micro indisponible : ${e.message}`)))}>
              {micOn ? '🎙️ Micro ouvert' : '🔇 Micro coupé'}
            </button>
            <div className="emotes">
              {EMOTES.map((e, i) => (
                <button key={e.kind} title={`${e.label} (${i + 1})`} onClick={() => socket.emit('avatar:emote', { kind: e.kind })}>{e.icon}</button>
              ))}
            </div>
          </div>
          {!inPalace && <NearPalace onEnter={onPalaceClick} />}
          <Nearby avatars={presence.avatars} />
          <p className="dock-hint">ZQSD ou flèches pour marcher (Maj pour courir) · clic pour aller quelque part · clic sur un palais pour y entrer · dézoome (molette) ou Tab pour revenir aux ordres</p>
        </div>
      )}

      {canDiplomat && effMode === 'orders' && cinema === null && !anim && <div className="zoom-hint">🔍 Zoome sur la carte pour prendre ton diplomate</div>}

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
            <button className="btn ghost" onClick={() => { setBlocked(null); setPalacePrompt(null); }}>Laisser tomber</button>
            <button className="btn" onClick={() => {
              const owner = (blocked ?? palacePrompt)!;
              call('space:knock', { owner }).then(() => toast(`Tu frappes à la porte de ${POWER_INFO[owner].name}…`)).catch((e) => toast(e.message));
              setBlocked(null); setPalacePrompt(null);
            }}>Frapper à la porte</button>
          </div>
        </div>
      )}
    </div>
  );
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
