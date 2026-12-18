import { useEffect, useMemo, useRef, useState } from 'react';
import {
  POWERS, POWER_INFO, PROV, RESULT_LABEL, adjustmentCounts, buildSites, describeOrder, phaseLabel, provOf, locName,
  type Order, type PhaseRecord, type Power, type UnitType,
} from '@diplo/shared';
import { call, socket, type GameView, type Me } from './api';
import { Board3D, type ArrowSpec } from './three/Board3D';
import { clickProvince, emptyEditor, highlights, setOrder, type Editor, type Mode } from './orderEditor';

type Tab = 'orders' | 'powers' | 'journal' | 'history';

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
  const phaseKey = useRef('');

  useEffect(() => {
    const watch = () => call<{ game: GameView }>('game:watch', id).then((r) => setGame(r.game)).catch((e) => setErr(e.message));
    const onState = (g: GameView) => { if (g.id === id) setGame(g); };
    const onResolved = (e: { gameId: string; record: PhaseRecord }) => {
      if (e.gameId !== id) return;
      setReplay(null);
      setAnim({ record: e.record, key: Date.now() });
    };
    socket.on('game:state', onState);
    socket.on('phase:resolved', onResolved);
    socket.on('connect', watch);
    if (socket.connected) watch();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => { socket.off('game:state', onState); socket.off('phase:resolved', onResolved); socket.off('connect', watch); clearInterval(t); };
  }, [id]);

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

  if (err) return <div className="splash">{err} · <a href="#">Retour</a></div>;
  if (!game) return <div className="splash">Chargement de la partie…</div>;

  const my = game.myPower;
  const state = game.state;
  const isReady = !!my && game.ready.includes(my);
  const canOrder = game.status === 'active' && !!my && game.toAct.includes(my) && replay === null;
  const delta = my ? adjustmentCounts(state)[my] : 0;

  const push = (orders: Order[], ready = false) => {
    setDraft(orders);
    if (my) call('orders:submit', { id, orders, ready }).catch((e) => setErr(e.message));
  };

  const onClick = (prov: string) => {
    if (!canOrder || !my) return;
    const r = clickProvince(state, my, editor, prov, delta);
    setEditor(r.editor);
    if (r.order) push(setOrder(draft, r.order));
  };

  const replayRecord = replay !== null ? game.history[replay] : null;
  const shownState = replayRecord ? replayRecord.state : state;
  const arrows: ArrowSpec[] = replayRecord
    ? replayRecord.orders.map((o) => ({ order: o.order, power: o.power, result: o.result }))
    : my ? draft.map((o) => ({ order: o, power: my })) : [];
  const hl = canOrder && my ? highlights(state, my, editor) : [];
  const timeLeft = game.deadlineAt ? Math.max(0, game.deadlineAt - now) : null;

  return (
    <div className="game">
      <div className="board">
        <Board3D
          state={shownState}
          arrows={anim ? [] : arrows}
          highlights={anim ? [] : hl}
          selected={editor.sel}
          onProvinceClick={onClick}
          onHover={setHover}
          anim={anim}
          onAnimDone={() => setAnim(null)}
        />
      </div>

      <header className="topbar">
        <a className="back" href="#">← Salon</a>
        <div className="title">
          <strong>{game.name}</strong>
          <span>{replayRecord ? `Historique · ${phaseLabel(replayRecord.state)}` : phaseLabel(state)}</span>
        </div>
        {timeLeft !== null && game.status === 'active' && <div className={`timer ${timeLeft < 60000 ? 'urgent' : ''}`}>⏱ {fmt(timeLeft)}</div>}
        {game.deadline.mode === 'none' && game.status === 'active' && <div className="timer calm">Sans limite</div>}
        {my ? <div className="mypower" style={{ borderColor: POWER_INFO[my].color }}>{POWER_INFO[my].name}</div> : <div className="mypower">Spectateur</div>}
      </header>

      {anim && <div className="resolving">Résolution · {phaseLabel(anim.record.state)}</div>}
      {hover && <div className="hover-tip">{PROV[hover].name}{PROV[hover].sc ? ' ★' : ''}{state.centers[hover] ? ` · ${POWER_INFO[state.centers[hover]].name}` : ''}</div>}

      {game.status === 'lobby' && <SeatPicker game={game} me={me} code={code} />}
      {game.status === 'finished' && game.result && (
        <div className="banner">
          {game.result.winner ? `Victoire de ${POWER_INFO[game.result.winner].name} !` : `Nul entre ${game.result.draw?.map((p) => POWER_INFO[p].name).join(', ')}`}
        </div>
      )}

      {game.status !== 'lobby' && (
        <aside className="panel">
          <nav className="tabs">
            {(['orders', 'powers', 'journal', 'history'] as Tab[]).map((t) => (
              <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {{ orders: 'Ordres', powers: 'Puissances', journal: 'Journal', history: 'Historique' }[t]}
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
              <HistoryTab game={game} replay={replay} setReplay={setReplay} onPlay={(i) => { setReplay(i); setAnim({ record: game.history[i], key: Date.now() }); }} />
            )}
          </div>
        </aside>
      )}
    </div>
  );
}

const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

function SeatPicker({ game, me, code }: { game: GameView; me: Me | null; code?: string }) {
  const [err, setErr] = useState('');
  const isCreator = me?.id === game.createdBy;
  const invite = game.inviteCode ? `${location.origin}${location.pathname}#/partie/${game.id}?code=${game.inviteCode}` : null;
  const run = (p: Promise<unknown>) => p.catch((e) => setErr(e.message));
  return (
    <div className="seat-picker">
      <h2>{game.name}</h2>
      <p className="hint">{game.deadline.mode === 'none' ? 'Sans limite : le tour passe quand tout le monde a validé.' : `Chronos : ${game.deadline.movement} min (mouvements), ${game.deadline.retreat} min (retraites), ${game.deadline.adjust} min (ajustements).`}</p>
      {invite && (
        <div className="invite">
          <span>Lien d'invitation</span>
          <input readOnly value={invite} onFocus={(e) => e.target.select()} />
          <button className="btn small" onClick={() => navigator.clipboard.writeText(invite)}>Copier</button>
        </div>
      )}
      <div className="seat-grid">
        {POWERS.map((p) => {
          const s = game.seats[p];
          const mine = game.myPower === p;
          return (
            <div key={p} className={`seat ${mine ? 'mine' : ''}`} style={{ borderColor: POWER_INFO[p].color }}>
              <div className="seat-name"><span className="dot" style={{ background: POWER_INFO[p].color }} />{POWER_INFO[p].name}</div>
              <div className="seat-who">{s ? (s.bot ? '🤖 Bot' : s.name) : 'Libre'}</div>
              {me && (!s || s.bot) && !mine && <button className="btn small" onClick={() => run(call('game:join', { id: game.id, power: p, code }))}>Prendre</button>}
              {isCreator && !s && <button className="btn small ghost" onClick={() => run(call('game:bot', { id: game.id, power: p, on: true }))}>+ Bot</button>}
              {isCreator && s?.bot && <button className="btn small ghost" onClick={() => run(call('game:bot', { id: game.id, power: p, on: false }))}>Retirer</button>}
            </div>
          );
        })}
      </div>
      {!me && <p className="hint"><a href="#">Connecte-toi</a> pour rejoindre la partie.</p>}
      {err && <p className="error">{err}</p>}
      <div className="row-end">
        {game.myPower && <button className="btn ghost" onClick={() => run(call('game:leave', { id: game.id }))}>Quitter</button>}
        {isCreator && <button className="btn" onClick={() => run(call('game:start', { id: game.id }))}>Lancer la partie (sièges vides → bots)</button>}
      </div>
    </div>
  );
}

function OrdersTab({ game, draft, editor, setEditor, canOrder, isReady, delta, onRemove, onOrder, onReady }: {
  game: GameView; draft: Order[]; editor: Editor; setEditor: (e: Editor) => void; canOrder: boolean; isReady: boolean; delta: number;
  onRemove: (i: number) => void; onOrder: (o: Order) => void; onReady: (r: boolean) => void;
}) {
  const my = game.myPower;
  const state = game.state;
  if (!my) return <p className="hint">Tu regardes cette partie en spectateur. Les ordres sont secrets jusqu'à la résolution.</p>;
  if (game.status !== 'active') return <p className="hint">La partie est terminée.</p>;
  if (!game.toAct.includes(my)) return <p className="hint">Rien à ordonner pour toi pendant cette phase. Les autres joueurs finissent.</p>;

  const unitType = (loc: string): UnitType =>
    (state.units.find((u) => provOf(u.loc) === provOf(loc)) ?? state.dislodged.find((d) => provOf(d.unit.loc) === provOf(loc))?.unit)?.type ?? 'A';
  const myUnits = state.phase === 'R' ? state.dislodged.filter((d) => d.unit.power === my).map((d) => d.unit) : state.units.filter((u) => u.power === my);
  const missing = state.phase === 'A' ? [] : myUnits.filter((u) => !draft.some((o) => o.type !== 'W' && provOf(o.loc) === provOf(u.loc)));

  const hint = (() => {
    if (state.phase === 'M') {
      if (!editor.sel) return 'Clique sur une de tes unités.';
      if (editor.mode === 'move') return 'Clique sur la destination (ou sur l\'unité elle-même pour tenir). Une armée côtière peut viser une côte lointaine : elle passera par convoi.';
      if (editor.mode === 'support') return editor.supTarget ? 'Clique sur la destination de l\'unité soutenue (ou sur elle-même pour un soutien en tenue).' : 'Clique sur l\'unité à soutenir.';
      return editor.supTarget ? 'Clique sur la destination de l\'armée convoyée.' : 'Clique sur l\'armée à convoyer.';
    }
    if (state.phase === 'R') return editor.sel ? 'Clique sur un territoire libre pour la retraite, ou dissous l\'unité.' : 'Clique sur ton unité délogée (cerclée de rouge).';
    if (delta > 0) return `Tu peux construire ${delta} unité${delta > 1 ? 's' : ''} : clique sur un de tes centres d'origine libres.`;
    if (delta < 0) return `Tu dois dissoudre ${-delta} unité${delta < -1 ? 's' : ''} : clique dessus.`;
    return '';
  })();

  const selUnit = editor.sel ? state.units.find((u) => u.loc === editor.sel) : undefined;
  const buildSite = state.phase === 'A' && editor.sel ? editor.sel : null;

  return (
    <div className="orders">
      <p className="hint">{hint}</p>

      {state.phase === 'M' && editor.sel && selUnit && (
        <div className="mode-bar">
          {(['move', 'support', 'convoy'] as Mode[]).filter((m) => m !== 'convoy' || (selUnit.type === 'F' && PROV[provOf(selUnit.loc)].type === 'sea')).map((m) => (
            <button key={m} className={editor.mode === m ? 'on' : ''} onClick={() => setEditor({ sel: editor.sel, mode: m })}>
              {{ move: 'Déplacer', support: 'Soutenir', convoy: 'Convoyer' }[m]}
            </button>
          ))}
          <button onClick={() => onOrder({ type: 'H', loc: selUnit.loc })}>Tenir</button>
          <button className="ghost" onClick={() => setEditor(emptyEditor)}>Annuler</button>
        </div>
      )}
      {state.phase === 'R' && editor.sel && (
        <div className="mode-bar">
          <button onClick={() => onOrder({ type: 'D', loc: editor.sel! })}>Dissoudre</button>
          <button className="ghost" onClick={() => setEditor(emptyEditor)}>Annuler</button>
        </div>
      )}
      {buildSite && buildSites(state, my).includes(provOf(buildSite)) && (
        <div className="mode-bar">
          <button onClick={() => onOrder({ type: 'B', loc: buildSite, unit: 'A' })}>Armée</button>
          {PROV[buildSite].type === 'coast' && (PROV[buildSite].coasts
            ? PROV[buildSite].coasts!.map((c) => <button key={c} onClick={() => onOrder({ type: 'B', loc: `${buildSite}/${c}`, unit: 'F' })}>Flotte {locName(`${buildSite}/${c}`).replace(PROV[buildSite].name, '').trim()}</button>)
            : <button onClick={() => onOrder({ type: 'B', loc: buildSite, unit: 'F' })}>Flotte</button>)}
          <button className="ghost" onClick={() => setEditor(emptyEditor)}>Annuler</button>
        </div>
      )}
      {state.phase === 'A' && delta > 0 && (
        <button className="btn small ghost" onClick={() => onOrder({ type: 'W' })}>Renoncer à une construction</button>
      )}
      {editor.coastChoice && (
        <div className="mode-bar">
          <span>Quelle côte ?</span>
          {editor.coastChoice.options.map((loc) => (
            <button key={loc} onClick={() => onOrder(editor.coastChoice!.kind === 'R' ? { type: 'R', loc: editor.coastChoice!.loc, to: loc } : { type: 'M', loc: editor.coastChoice!.loc, to: loc })}>{locName(loc)}</button>
          ))}
        </div>
      )}

      <ul className="order-list">
        {draft.map((o, i) => (
          <li key={i}>
            <span>{describeOrder(o, o.type === 'B' ? o.unit : o.type === 'W' ? 'A' : unitType(o.loc))}</span>
            {canOrder && <button className="x" onClick={() => onRemove(i)} title="Retirer">×</button>}
          </li>
        ))}
        {missing.map((u) => <li key={u.loc} className="missing">{u.type === 'A' ? 'Armée' : 'Flotte'} {locName(u.loc)} : {state.phase === 'R' ? 'sera dissoute' : 'tiendra (pas d\'ordre)'}</li>)}
      </ul>

      <div className="ready-row">
        <button className={`btn big ${isReady ? 'ready' : ''}`} disabled={!canOrder} onClick={() => onReady(!isReady)}>
          {isReady ? '✓ Ordres validés (cliquer pour modifier)' : 'Valider mes ordres'}
        </button>
        <p className="hint">{game.toAct.filter((p) => game.ready.includes(p)).length}/{game.toAct.length} puissances ont validé. Tes ordres restent secrets jusqu'à la résolution.</p>
      </div>

      <DrawVote game={game} />
    </div>
  );
}

function DrawVote({ game }: { game: GameView }) {
  const my = game.myPower!;
  const on = game.drawVotes.includes(my);
  return (
    <div className="draw">
      <button className="btn small ghost" onClick={() => call('game:draw', { id: game.id, on: !on })}>{on ? 'Retirer ma proposition de nul' : 'Proposer un nul'}</button>
      {game.drawVotes.length > 0 && <span className="hint">{game.drawVotes.length} vote{game.drawVotes.length > 1 ? 's' : ''} pour le nul</span>}
    </div>
  );
}

function PowersTab({ game }: { game: GameView }) {
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const o of Object.values(game.state.centers)) c[o] = (c[o] ?? 0) + 1;
    return c;
  }, [game.state.centers]);
  return (
    <table className="powers">
      <thead><tr><th>Puissance</th><th>Joueur</th><th>Centres</th><th>Unités</th><th /></tr></thead>
      <tbody>
        {[...POWERS].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0)).map((p: Power) => (
          <tr key={p}>
            <td><span className="dot" style={{ background: POWER_INFO[p].color }} />{POWER_INFO[p].name}</td>
            <td>{game.seats[p]?.bot ? '🤖' : game.seats[p]?.name}</td>
            <td>{counts[p] ?? 0}</td>
            <td>{game.state.units.filter((u) => u.power === p).length}</td>
            <td>{game.toAct.includes(p) ? (game.ready.includes(p) ? '✓' : '…') : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function JournalTab({ game }: { game: GameView }) {
  const items = [...game.history].reverse();
  if (!items.length) return <p className="hint">Le premier numéro paraîtra après la première résolution.</p>;
  return (
    <div className="journal">
      <div className="journal-mast">LE COURRIER DE L'EUROPE</div>
      {items.map((r) => (
        <article key={r.name}>
          <h4>{phaseLabel(r.state)}</h4>
          {r.journal?.map((l, i) => <p key={i}>{l}</p>)}
        </article>
      ))}
    </div>
  );
}

function HistoryTab({ game, replay, setReplay, onPlay }: { game: GameView; replay: number | null; setReplay: (i: number | null) => void; onPlay: (i: number) => void }) {
  if (!game.history.length) return <p className="hint">Aucune phase résolue pour l'instant.</p>;
  const r = replay !== null ? game.history[replay] : null;
  return (
    <div className="history">
      <div className="history-nav">
        <button className="btn small ghost" disabled={replay === 0} onClick={() => setReplay(replay === null ? game.history.length - 1 : Math.max(0, replay - 1))}>◀</button>
        <select value={replay ?? ''} onChange={(e) => setReplay(e.target.value === '' ? null : +e.target.value)}>
          <option value="">En direct</option>
          {game.history.map((h, i) => <option key={h.name} value={i}>{phaseLabel(h.state)}</option>)}
        </select>
        <button className="btn small ghost" disabled={replay === null} onClick={() => setReplay(replay! + 1 >= game.history.length ? null : replay! + 1)}>▶</button>
        {replay !== null && <button className="btn small" onClick={() => onPlay(replay)}>Rejouer</button>}
      </div>
      {r && (
        <ul className="order-list">
          {r.orders.map((o, i) => (
            <li key={i} className={o.result === 'ok' ? '' : 'fail'}>
              <span className="dot" style={{ background: POWER_INFO[o.power].color }} />
              <span>{describeOrder(o.order, o.unitType)}</span>
              <em>{RESULT_LABEL[o.result]}{o.dislodged ? ' · délogée' : ''}{o.note ? ` · ${o.note}` : ''}</em>
            </li>
          ))}
        </ul>
      )}
      {!r && <p className="hint">Choisis une phase pour revoir la carte et les ordres de tout le monde, puis « Rejouer » pour l'animation.</p>}
    </div>
  );
}
