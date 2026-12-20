import { useEffect, useState } from 'react';
import { POWERS, POWER_INFO, type Power } from '@diplo/shared';
import { call, socket, type DeadlineConfig, type LobbyGame, type Me } from './api';
import { HeroMap } from './HeroMap';

export function Lobby({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const [games, setGames] = useState<LobbyGame[]>([]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const onList = (l: LobbyGame[]) => setGames(l);
    socket.on('lobby:list', onList);
    const join = () => socket.emit('lobby:join');
    socket.on('connect', join);
    if (socket.connected) join();
    return () => { socket.off('lobby:list', onList); socket.off('connect', join); socket.emit('lobby:leave'); };
  }, []);

  const mine = games.filter((g) => g.mine);
  const open = games.filter((g) => !g.mine && g.status === 'lobby');
  const live = games.filter((g) => !g.mine && g.status !== 'lobby');

  return (
    <div className="lobby">
      <HeroMap />
      <header className="lobby-head">
        <h1>🕊️ Diplomatie</h1>
        <div className="me">
          {me.avatar ? <img src={me.avatar} alt="" /> : <span className="avatar-letter">{me.name[0]?.toUpperCase()}</span>}
          <span>{me.name}</span>
          <button className="btn small ghost" title="Banc d'essai du négociateur en carton (pop-up)"
            onClick={() => window.open('/carton.html', 'carton', 'width=1000,height=860')}>📦 Test Carton</button>
          <button className="btn small ghost" onClick={onLogout}>Déconnexion</button>
        </div>
      </header>
      <div className="lobby-body">
        <section>
          <div className="lobby-hero">
            <div>
              <h2>Bonsoir, {me.name} 👋</h2>
              <p className="hint">Crée une partie, envoie le lien à tes amis, complète avec des bots si besoin.</p>
            </div>
            <button className="btn big" style={{ width: 'auto' }} onClick={() => setCreating(true)}>＋ Nouvelle partie</button>
          </div>
          <h2>Mes parties</h2>
          {mine.length === 0 && <div className="empty">Aucune partie pour l'instant.</div>}
          <GameList games={mine} />
          <h2>Parties publiques ouvertes</h2>
          {open.length === 0 && <div className="empty">Aucune partie publique en attente de joueurs.</div>}
          <GameList games={open} />
          <h2>À regarder en spectateur</h2>
          {live.length === 0 && <div className="empty">Rien à regarder pour le moment.</div>}
          <GameList games={live} />
        </section>
      </div>
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function GameList({ games }: { games: LobbyGame[] }) {
  return (
    <div className="game-list">
      {games.map((g) => {
        const filled = POWERS.filter((p) => g.seats[p]).length;
        return (
          <a key={g.id} className="game-card" href={`#/partie/${g.id}`}>
            <div className="game-card-title">
              <strong>{g.name}</strong>
              <span className={`tag ${g.status}`}>{g.status === 'lobby' ? `${filled}/7 joueurs` : g.status === 'active' ? g.phase : 'Terminée'}</span>
            </div>
            <div className="seats">
              {POWERS.map((p) => (
                <span key={p} className="seat-dot" title={`${POWER_INFO[p].name} : ${g.seats[p]?.name ?? 'libre'}`}
                  style={{ background: g.seats[p] ? POWER_INFO[p].color : 'transparent', borderColor: POWER_INFO[p].color }} />
              ))}
              <span className="hint">{g.deadline.mode === 'none' ? 'Sans limite de temps' : `Chrono ${g.deadline.movement} min`}{g.visibility === 'private' ? ' · privée' : ''}</span>
            </div>
          </a>
        );
      })}
    </div>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('Partie entre amis');
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');
  const [mode, setMode] = useState<'none' | 'timer'>('none');
  const [movement, setMovement] = useState(15);
  const [retreat, setRetreat] = useState(5);
  const [adjust, setAdjust] = useState(5);
  const [power, setPower] = useState<Power | 'random'>('random');
  const [intercept, setIntercept] = useState(true);
  const [sandbox, setSandbox] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    const deadline: DeadlineConfig = mode === 'none' ? { mode } : { mode, movement, retreat, adjust };
    try {
      const r = await call<{ id: string }>('game:create', { name, visibility, deadline, power, pigeonInterception: intercept, sandbox });
      location.hash = `#/partie/${r.id}`;
    } catch (e) { setErr((e as Error).message); }
  };

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Nouvelle partie</h2>
        <label>Nom<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
        <label>Visibilité
          <div className="seg">
            <button className={visibility === 'private' ? 'on' : ''} onClick={() => setVisibility('private')}>Privée (sur invitation)</button>
            <button className={visibility === 'public' ? 'on' : ''} onClick={() => setVisibility('public')}>Publique</button>
          </div>
        </label>
        <label>Rythme des tours
          <div className="seg">
            <button className={mode === 'none' ? 'on' : ''} onClick={() => setMode('none')}>Sans limite</button>
            <button className={mode === 'timer' ? 'on' : ''} onClick={() => setMode('timer')}>Avec chronos</button>
          </div>
        </label>
        {mode === 'none' && <p className="hint">Le tour passe dès que tout le monde a validé ses ordres.</p>}
        {mode === 'timer' && (
          <div className="timers">
            <label>Mouvements (min)<input type="number" min={1} value={movement} onChange={(e) => setMovement(+e.target.value)} /></label>
            <label>Retraites (min)<input type="number" min={1} value={retreat} onChange={(e) => setRetreat(+e.target.value)} /></label>
            <label>Ajustements (min)<input type="number" min={1} value={adjust} onChange={(e) => setAdjust(+e.target.value)} /></label>
          </div>
        )}
        <label className="check"><input type="checkbox" checked={sandbox} onChange={(e) => setSandbox(e.target.checked)} /> 🧪 Bac à sable : je joue les 7 puissances, je pose les unités où je veux et je résous quand je veux (pour tester)</label>
        <label className="check"><input type="checkbox" checked={intercept} onChange={(e) => setIntercept(e.target.checked)} /> Les pigeons voyageurs peuvent être interceptés au-dessus des troupes étrangères</label>
        <label>Ta puissance
          <select value={power} onChange={(e) => setPower(e.target.value as Power | 'random')}>
            <option value="random">Au hasard</option>
            {POWERS.map((p) => <option key={p} value={p}>{POWER_INFO[p].name}</option>)}
          </select>
        </label>
        {err && <p className="error">{err}</p>}
        <div className="row-end">
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn" onClick={submit}>Créer</button>
        </div>
      </div>
    </div>
  );
}
