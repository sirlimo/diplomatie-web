import { useState } from 'react';
import { POWERS, POWER_INFO, type Power, type Treaty } from '@diplo/shared';
import { call, type GameView } from '../api';

type Sub = 'space' | 'pigeons' | 'treaties' | 'news';

export function DiplomacyPanel({ game, toast }: { game: GameView; toast: (t: string) => void }) {
  const [sub, setSub] = useState<Sub>('pigeons');
  const my = game.myPower;
  const social = game.social;
  if (!my || !social) return <p className="hint">Les spectateurs ne peuvent pas envoyer de diplomates. Ils voient la carte et les dépêches publiques.</p>;
  const run = (p: Promise<unknown>) => p.catch((e) => toast(e.message));
  const unread = social.feed.length;
  return (
    <div className="diplo">
      <div className="subtabs">
        {([['pigeons', '🕊️ Pigeons'], ['treaties', '📜 Traités'], ['space', '🏰 Mon espace'], ['news', `📰 Dépêches${unread ? ` (${Math.min(unread, 99)})` : ''}`]] as [Sub, string][]).map(([k, l]) => (
          <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{l}</button>
        ))}
      </div>
      {sub === 'pigeons' && <PigeonsTab game={game} my={my} run={run} />}
      {sub === 'treaties' && <TreatiesTab game={game} my={my} run={run} />}
      {sub === 'space' && <SpaceTab game={game} my={my} run={run} />}
      {sub === 'news' && (
        <ul className="feed">
          {[...social.feed].reverse().map((f, i) => (
            <li key={i} className={f.kind}><time>{new Date(f.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time>{f.text}</li>
          ))}
          {!social.feed.length && <p className="hint">Aucune dépêche pour l'instant.</p>}
        </ul>
      )}
    </div>
  );
}

type Run = (p: Promise<unknown>) => void;
const others = (my: Power) => POWERS.filter((p) => p !== my);

function PigeonsTab({ game, my, run }: { game: GameView; my: Power; run: Run }) {
  const [to, setTo] = useState<Power>(others(my)[0]);
  const [text, setText] = useState('');
  const pigeons = game.social!.pigeons;
  const mine = pigeons.filter((p) => p.from === my || p.to === my || p.interceptedBy === my).reverse();
  return (
    <div>
      <div className="card compose">
        <label>Destinataire
          <div className="power-pick">
            {others(my).map((p) => (
              <button key={p} className={to === p ? 'on' : ''} style={{ ['--c' as string]: POWER_INFO[p].color }} onClick={() => setTo(p)}>{POWER_INFO[p].name}</button>
            ))}
          </div>
        </label>
        <textarea placeholder="Votre Excellence, …" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} rows={4} />
        <button className="btn" disabled={!text.trim()} onClick={() => { run(call('pigeon:send', { to, text })); setText(''); }}>Lâcher le pigeon 🕊️</button>
        <p className="hint">Le pigeon vole de capitale en capitale : plus c'est loin, plus c'est long.{game.options?.pigeonInterception ? ' Attention : il peut être intercepté au-dessus des troupes étrangères.' : ''}</p>
      </div>
      <ul className="letters">
        {mine.map((p) => {
          const inbound = p.to === my;
          const intercepted = p.interceptedBy === my && p.from !== my;
          const left = Math.max(0, p.arrivesAt - Date.now());
          return (
            <li key={p.id} className={`letter ${inbound ? 'in' : intercepted ? 'spy' : 'out'}`}>
              <header>
                {intercepted ? '🦅 Intercepté' : inbound ? '📩 De' : '📤 À'} <strong>{POWER_INFO[intercepted ? p.from : inbound ? p.from : p.to].name}</strong>
                {intercepted && <> → {POWER_INFO[p.to].name}</>}
                <span className="when">{p.delivered ? 'arrivé' : `en vol · ${Math.ceil(left / 1000)} s`}</span>
              </header>
              {p.text ? <p>{p.text}</p> : <p className="hint">Le pigeon est encore en route…</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TreatiesTab({ game, my, run }: { game: GameView; my: Power; run: Run }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [parties, setParties] = useState<Power[]>([]);
  const treaties = game.social!.treaties;
  return (
    <div>
      <div className="card compose">
        <input placeholder="Titre (ex. Pacte de non-agression de Tyrol)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        <textarea placeholder="Les hautes parties contractantes s'engagent à…" value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={2000} />
        <div className="power-pick">
          {others(my).map((p) => (
            <button key={p} className={parties.includes(p) ? 'on' : ''} style={{ ['--c' as string]: POWER_INFO[p].color }}
              onClick={() => setParties(parties.includes(p) ? parties.filter((x) => x !== p) : [...parties, p])}>{POWER_INFO[p].name}</button>
          ))}
        </div>
        <button className="btn" disabled={!parties.length || !title.trim()} onClick={() => { run(call('treaty:propose', { title, text, parties })); setTitle(''); setText(''); setParties([]); }}>Proposer le traité 📜</button>
        <p className="hint">Un traité signé reste secret entre signataires. S'il est rompu, toute l'Europe l'apprend.</p>
      </div>
      {treaties.slice().reverse().map((t) => <TreatyCard key={t.id} t={t} my={my} run={run} />)}
    </div>
  );
}

function TreatyCard({ t, my, run }: { t: Treaty; my: Power; run: Run }) {
  const party = t.parties.includes(my);
  return (
    <div className={`treaty ${t.status}`}>
      <div className="seal">{t.status === 'broken' ? '💔' : t.status === 'signed' ? '🔏' : '✒️'}</div>
      <h4>{t.title}</h4>
      {t.text && <p className="treaty-text">{t.text}</p>}
      <div className="sigs">
        {t.parties.map((p) => (
          <span key={p} className={t.signed.includes(p) ? 'signed' : ''} style={{ ['--c' as string]: POWER_INFO[p].color }}>
            {t.signed.includes(p) ? '✓ ' : '… '}{POWER_INFO[p].name}
          </span>
        ))}
      </div>
      {t.status === 'broken' && <p className="broken">Rompu par {POWER_INFO[t.brokenBy!].name}</p>}
      {party && t.status === 'proposed' && !t.signed.includes(my) && <button className="btn small" onClick={() => run(call('treaty:sign', { tid: t.id }))}>Signer</button>}
      {party && t.status === 'proposed' && t.signed.includes(my) && <button className="btn small ghost" onClick={() => run(call('treaty:break', { tid: t.id }))}>Retirer</button>}
      {party && t.status === 'signed' && <button className="btn small danger" onClick={() => { if (confirm('Rompre ce traité ? Toute l\'Europe le saura.')) run(call('treaty:break', { tid: t.id })); }}>Rompre</button>}
    </div>
  );
}

function SpaceTab({ game, my, run }: { game: GameView; my: Power; run: Run }) {
  const rules = game.social!.spaces[my];
  return (
    <div>
      <div className="card">
        <div className="row-between">
          <div>
            <strong>{rules.closed ? '🔒 Frontières fermées' : '🔓 Frontières ouvertes'}</strong>
            <p className="hint">{rules.closed ? 'Personne ne voit ni n\'entend ce qui se passe chez toi, sauf tes invités.' : 'Tous les diplomates peuvent circuler sur ton territoire.'}</p>
          </div>
          <button className={`btn ${rules.closed ? 'ghost' : ''}`} onClick={() => run(call('space:close', { closed: !rules.closed }))}>{rules.closed ? 'Ouvrir' : 'Fermer'}</button>
        </div>
      </div>
      <h4 className="section">Invités (espace et palais)</h4>
      <div className="guest-list">
        {others(my).map((p) => {
          const on = rules.allowed.includes(p);
          return (
            <div key={p} className="guest">
              <span className="dot" style={{ background: POWER_INFO[p].color }} />{POWER_INFO[p].name}
              <span className="grow" />
              <button className={`btn small ${on ? 'ghost' : ''}`} onClick={() => run(call('space:invite', { guest: p, on: !on }))}>{on ? 'Expulser' : 'Inviter'}</button>
            </div>
          );
        })}
      </div>
      <p className="hint">Ton palais est toujours privé : on y entre sur invitation, ou en frappant à la porte si tu acceptes.</p>
    </div>
  );
}
