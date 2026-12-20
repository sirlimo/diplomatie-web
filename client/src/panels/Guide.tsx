// Guide de partie : fenêtre à chaque changement de phase, et assistant d'ouverture en 1901.
import { useEffect, useState } from 'react';
import {
  OPENINGS, PHASE_HELP, POWER_INFO, adjustmentCounts, openingOrders, phaseLabel,
  type GameState, type Order, type Power,
} from '@diplo/shared';

const TIPS_KEY = 'diplo.phaseTips';

/** Fenêtre qui explique quoi faire à chaque nouvelle phase. */
export function PhaseTip({ state, my, canOrder, hidden }: { state: GameState; my: Power | null; canOrder: boolean; hidden: boolean }) {
  const key = `${state.year}${state.season}${state.phase}`;
  const [seen, setSeen] = useState('');
  const [off, setOff] = useState(() => localStorage.getItem(TIPS_KEY) === 'off');
  if (off || hidden || seen === key || state.winner) return null;
  const help = PHASE_HELP[state.phase];
  let mine = '';
  if (my) {
    if (state.phase === 'A') {
      const n = adjustmentCounts(state)[my] ?? 0;
      mine = n > 0 ? `Tu peux construire ${n} unité${n > 1 ? 's' : ''}.` : n < 0 ? `Tu dois retirer ${-n} unité${n < -1 ? 's' : ''}.` : '';
    } else if (state.phase === 'R') {
      const n = state.dislodged.filter((d) => d.unit.power === my).length;
      mine = n ? `${n} de tes unités ${n > 1 ? 'doivent' : 'doit'} reculer.` : '';
    } else {
      mine = `Tu as ${state.units.filter((u) => u.power === my).length} unités à diriger.`;
    }
    if (!canOrder) mine = 'Rien à faire pour toi cette fois : attends les autres.';
  }
  return (
    <div className="phase-tip" role="dialog">
      <div className="phase-tip-head">
        <span className="phase-tip-season">{phaseLabel(state)}</span>
        <strong>{help.title}</strong>
      </div>
      {mine && <p className="phase-tip-mine">{mine}</p>}
      {canOrder && (
        <ol>
          {help.steps.map((s) => <li key={s}>{s}</li>)}
        </ol>
      )}
      <div className="row">
        <button className="ghost" onClick={() => { localStorage.setItem(TIPS_KEY, 'off'); setOff(true); }}>Ne plus afficher</button>
        <button onClick={() => setSeen(key)}>Compris</button>
      </div>
    </div>
  );
}

/** Assistant d'ouverture : propose les ouvertures classiques de sa puissance au printemps 1901,
 *  puis rappelle la suite conseillée à l'automne. */
export function OpeningAssistant({ gameId, state, my, canOrder, onApply }: {
  gameId: string; state: GameState; my: Power; canOrder: boolean; onApply: (orders: Order[]) => void;
}) {
  const store = `diplo.opening.${gameId}`;
  const [chosen, setChosen] = useState<string | null>(() => localStorage.getItem(store));
  const [open, setOpen] = useState(true);
  const [sel, setSel] = useState(0);
  useEffect(() => { if (chosen) localStorage.setItem(store, chosen); }, [chosen, store]);
  if (state.year !== 1901 || state.phase !== 'M' || !canOrder) return null;
  const list = OPENINGS[my];
  const color = POWER_INFO[my].color;
  if (!open) return <button className="opening-reopen" onClick={() => setOpen(true)}>💡 Assistant d'ouverture</button>;

  if (state.season === 'F') {
    const op = list.find((o) => o.id === chosen);
    return (
      <div className="opening-card" style={{ ['--c' as string]: color }}>
        <div className="opening-head"><strong>💡 Automne 1901</strong><button className="x" onClick={() => setOpen(false)}>×</button></div>
        {op ? (
          <>
            <p className="muted">Tu as ouvert en <b>{op.name}</b>. Suite conseillée :</p>
            <p>{op.autumn}</p>
          </>
        ) : <p>À l'automne, les centres neutres pris le restent : vise les centres libres proches et protège tes centres d'origine.</p>}
        <p className="muted">Les centres sont comptés après l'automne : chaque nouveau centre donne une unité de plus.</p>
      </div>
    );
  }

  const op = list[sel];
  return (
    <div className="opening-card" style={{ ['--c' as string]: color }}>
      <div className="opening-head"><strong>💡 Ouvertures · {POWER_INFO[my].name}</strong><button className="x" onClick={() => setOpen(false)}>×</button></div>
      <p className="muted">Les grands classiques du premier tour. Choisis-en une pour remplir tes ordres, tu pourras ensuite les modifier.</p>
      <div className="opening-tabs">
        {list.map((o, i) => (
          <button key={o.id} className={i === sel ? 'on' : ''} onClick={() => setSel(i)}>
            {o.name}<span className={`tag ${o.style}`}>{o.style}</span>
          </button>
        ))}
      </div>
      <div className="opening-body">
        <p><b>L'idée.</b> {op.idea}</p>
        <p><b>Attention.</b> {op.risk}</p>
        <p><b>À l'automne.</b> {op.autumn}</p>
        <code>{op.orders.join(' · ')}</code>
      </div>
      <button className="opening-apply" onClick={() => { onApply(openingOrders(op)); setChosen(op.id); }}>
        {chosen === op.id ? '✓ Ouverture appliquée' : 'Appliquer cette ouverture'}
      </button>
    </div>
  );
}
