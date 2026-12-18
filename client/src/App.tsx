import { useEffect, useState } from 'react';
import { fetchMe, guestLogin, logout, socket, type AuthInfo } from './api';
import { Lobby } from './Lobby';
import { GameScreen } from './GameScreen';
import { HeroMap } from './HeroMap';

function useHashRoute() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export function App() {
  const [auth, setAuth] = useState<AuthInfo | null>(null);
  const hash = useHashRoute();

  useEffect(() => { fetchMe().then(setAuth).catch(() => setAuth({ user: null, providers: { google: false, discord: false, guest: true } })); }, []);
  useEffect(() => {
    if (!auth) return;
    socket.disconnect().connect();
  }, [auth?.user?.id]);

  if (!auth) return <div className="splash">Chargement…</div>;

  const m = hash.match(/^#\/partie\/([a-f0-9]+)(?:\?code=([a-f0-9]+))?/);
  if (m) return <GameScreen id={m[1]} code={m[2]} me={auth.user} onLogin={() => (location.hash = '')} />;

  if (!auth.user) return <Login auth={auth} onDone={(user) => setAuth({ ...auth, user })} />;
  return (
    <Lobby
      me={auth.user}
      onLogout={async () => { await logout(); setAuth({ ...auth, user: null }); }}
    />
  );
}

function Login({ auth, onDone }: { auth: AuthInfo; onDone: (u: NonNullable<AuthInfo['user']>) => void }) {
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  return (
    <div className="login">
      <HeroMap />
      <div className="login-card">
        <div className="crest">🕊️</div>
        <h1>Diplomatie</h1>
        <p className="subtitle">Europe, 1901. Sept puissances, une seule couronne.</p>
        {auth.providers.google && <a className="btn btn-google" href="/auth/google">Continuer avec Google</a>}
        {auth.providers.discord && <a className="btn btn-discord" href="/auth/discord">Continuer avec Discord</a>}
        {!auth.providers.google && !auth.providers.discord && (
          <p className="hint">Les connexions Google et Discord s'activent dès que les clés sont configurées sur le serveur (voir README).</p>
        )}
        {auth.providers.guest && (
          <form onSubmit={async (e) => { e.preventDefault(); try { onDone(await guestLogin(name)); } catch (er) { setErr((er as Error).message); } }}>
            <div className="sep">{auth.providers.google || auth.providers.discord ? 'ou en invité' : 'Entrer en invité'}</div>
            <input placeholder="Ton pseudo" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
            <button className="btn" disabled={name.trim().length < 2}>Entrer</button>
            {err && <p className="error">{err}</p>}
          </form>
        )}
        <div className="features">
          <span>⚔️ Règles officielles</span><span>🗺️ Carte 3D animée</span>
          <span>🎩 Diplomates incarnés</span><span>🎙️ Voix de proximité</span>
          <span>🕊️ Pigeons voyageurs</span><span>📜 Traités secrets</span>
        </div>
      </div>
    </div>
  );
}
