import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import { POWERS, type Order, type Power } from '@diplo/shared';
import { mountAuth, userFromCookieHeader } from './auth';
import { GameManager, type DeadlineConfig } from './games';
import { SocialHub } from './social';
import type { User } from './store';

const PORT = Number(process.env.PORT ?? 3001);
const app = express();
app.use(express.json({ limit: '100kb' }));
mountAuth(app);
app.get('/health', (_req, res) => res.json({ ok: true }));

// En production, le serveur sert aussi le client compilé
const clientDist = path.resolve(import.meta.dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  // index.html jamais mis en cache (sinon le navigateur garde l'ancienne version après un déploiement) ;
  // les fichiers d'assets ont un nom haché, ils peuvent être gardés longtemps
  const noCache = (res: express.Response) => res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  app.use(express.static(clientDist, {
    index: false,
    setHeaders: (res, file) => { if (file.endsWith('.html')) noCache(res); else if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); },
  }));
  app.get(/^\/(?!auth|socket\.io).*/, (_req, res) => { noCache(res); res.sendFile(path.join(clientDist, 'index.html')); });
}

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, credentials: true } });

const userOf = (s: Socket): User | undefined => s.data.user;

let hub: SocialHub | undefined;
const games = new GameManager(async (g, ev) => {
  const sockets = await io.in(`game:${g.id}`).fetchSockets();
  if (ev.type === 'resolved') io.to(`game:${g.id}`).emit('phase:resolved', { gameId: g.id, record: ev.record, next: g.state });
  for (const s of sockets) {
    s.emit('game:state', games.view(g, s.data.user));
    hub?.ensure(s as unknown as Socket, g);
  }
  broadcastLobby();
});

// eslint-disable-next-line prefer-const
hub = new SocialHub(io, games);
games.socialView = (g, me) => hub.view(g, me);

let lobbyTimer: NodeJS.Timeout | undefined;
function broadcastLobby() {
  clearTimeout(lobbyTimer);
  lobbyTimer = setTimeout(async () => {
    for (const s of await io.in('lobby').fetchSockets()) s.emit('lobby:list', games.list(s.data.user));
  }, 100);
}

io.on('connection', (socket) => {
  socket.data.user = userFromCookieHeader(socket.handshake.headers.cookie);

  const handle = <T>(event: string, fn: (payload: T, user: User) => unknown) => {
    socket.on(event, (payload: T, ack?: (r: unknown) => void) => {
      const user = userOf(socket);
      try {
        if (!user) throw new Error('Connecte-toi d\'abord');
        const r = fn(payload, user);
        ack?.({ ok: true, ...(r && typeof r === 'object' ? r : {}) });
      } catch (e) {
        ack?.({ ok: false, error: (e as Error).message });
      }
    });
  };
  const gameOf = (id: string) => {
    const g = games.games.get(id);
    if (!g) throw new Error('Partie introuvable');
    return g;
  };

  socket.on('lobby:join', () => {
    socket.join('lobby');
    socket.emit('lobby:list', games.list(userOf(socket)));
  });
  socket.on('lobby:leave', () => socket.leave('lobby'));

  socket.on('game:watch', (id: string, ack?: (r: unknown) => void) => {
    const g = games.games.get(id);
    if (!g) return ack?.({ ok: false, error: 'Partie introuvable' });
    for (const r of socket.rooms) if (r.startsWith('game:')) socket.leave(r);
    socket.join(`game:${id}`);
    hub.join(socket, g, userOf(socket));
    ack?.({ ok: true, game: games.view(g, userOf(socket)) });
  });

  handle<{ name: string; visibility: 'public' | 'private'; deadline: DeadlineConfig; power?: Power | 'random'; pigeonInterception?: boolean; sandbox?: boolean }>('game:create', (p, user) => {
    const g = games.create(user, p);
    if (!p.sandbox) games.join(g, user, p.power ?? 'random');
    return { id: g.id };
  });
  handle<{ id: string; power: Power | 'random'; code?: string }>('game:join', (p, user) => {
    const g = gameOf(p.id);
    if (p.power !== 'random' && !POWERS.includes(p.power)) throw new Error('Puissance inconnue');
    return { power: games.join(g, user, p.power, p.code) };
  });
  handle<{ id: string }>('game:leave', (p, user) => games.leave(gameOf(p.id), user));
  handle<{ id: string; power: Power; on: boolean }>('game:bot', (p, user) => games.setBot(gameOf(p.id), user, p.power, p.on));
  handle<{ id: string }>('game:start', (p, user) => games.start(gameOf(p.id), user));
  handle<{ id: string; orders: Order[]; ready: boolean }>('orders:submit', (p, user) => games.submit(gameOf(p.id), user, p.orders, !!p.ready));
  handle<{ id: string; power: Power }>('sandbox:as', (p, user) => games.sandboxAs(gameOf(p.id), user, p.power));
  handle<{ id: string; edit: Parameters<GameManager['sandboxEdit']>[2] }>('sandbox:edit', (p, user) => games.sandboxEdit(gameOf(p.id), user, p.edit));
  handle<{ id: string }>('sandbox:resolve', (p, user) => games.sandboxResolve(gameOf(p.id), user));
  handle<{ id: string; puppet: unknown }>('puppet:save', (p, user) => games.savePuppet(gameOf(p.id), user, p.puppet));
  handle<{ id: string; on: boolean }>('game:draw', (p, user) => games.voteDraw(gameOf(p.id), user, !!p.on));

  // ----- Diplomatie incarnée -----
  socket.on('disconnect', () => hub.leave(socket));
  const quiet = <T>(event: string, fn: (p: T) => void) => socket.on(event, (p: T) => { try { fn(p); } catch { /* ignoré */ } });
  quiet<{ x: number; z: number; rot: number; y?: number }>('avatar:move', (p) => hub.move(socket, p));
  quiet<{ kind: Parameters<SocialHub['emote']>[1] }>('avatar:emote', (p) => hub.emote(socket, p.kind));
  // conférence de presse : l'orateur a fini de parler (tous les écrans passent à la suite)
  quiet<{ key: string }>('press:done', (p) => {
    const gid = socket.data.gameId as string | undefined;
    const g = gid ? games.games.get(gid) : undefined;
    const user = userOf(socket);
    if (!g || !user || typeof p?.key !== 'string' || p.key.length > 120) return;
    const power = games.powerOf(g, user.id);
    if (!power || !p.key.endsWith(`|${power}`)) return;
    io.to(`game:${g.id}`).emit('press:done', { gameId: g.id, key: p.key });
  });
  quiet<{ mic: boolean; speaking: boolean }>('voice:state', (p) => hub.voiceState(socket, p));
  socket.on('rtc:signal', async (p: { to: string; data: unknown }) => {
    const gid = socket.data.gameId;
    if (!gid || typeof p?.to !== 'string') return;
    const target = (await io.in(`game:${gid}`).fetchSockets()).find((s) => s.id === p.to);
    if (target) target.emit('rtc:signal', { from: socket.id, data: p.data });
  });

  /** Partie courante et puissance du joueur. */
  const ctx = (user: User) => {
    const g = gameOf(socket.data.gameId);
    const power = games.powerOf(g, user.id);
    if (!power) throw new Error('Réservé aux joueurs de la partie');
    return { g, power };
  };
  handle<{ owner: Power }>('palace:enter', (p) => hub.enterPalace(socket, p.owner));
  handle('palace:exit', () => hub.exitPalace(socket));
  handle<{ config: Parameters<SocialHub['savePalace']>[2] }>('palace:save', (p, user) => { const c = ctx(user); hub.savePalace(c.g, c.power, p.config); });
  handle<{ closed: boolean }>('space:close', (p, user) => { const c = ctx(user); hub.setClosed(c.g, c.power, !!p.closed); });
  handle<{ guest: Power; on: boolean }>('space:invite', (p, user) => { const c = ctx(user); if (!POWERS.includes(p.guest) || p.guest === c.power) throw new Error('Invité inconnu'); hub.invite(c.g, c.power, p.guest, !!p.on); });
  handle<{ owner: Power }>('space:knock', (p, user) => { const c = ctx(user); if (!POWERS.includes(p.owner)) throw new Error('Inconnu'); hub.knock(c.g, c.power, p.owner, user.name); });
  handle<{ visitor: Power; accept: boolean }>('space:answer', (p, user) => {
    const c = ctx(user);
    if (!POWERS.includes(p.visitor)) throw new Error('Inconnu');
    if (p.accept) hub.invite(c.g, c.power, p.visitor, true);
    io.to(`game:${c.g.id}`).emit('space:answered', { owner: c.power, visitor: p.visitor, accept: !!p.accept });
  });
  handle<{ title: string; text: string; parties: Power[] }>('treaty:propose', (p, user) => { const c = ctx(user); hub.propose(c.g, c.power, p); });
  handle<{ tid: string }>('treaty:sign', (p, user) => { const c = ctx(user); hub.sign(c.g, c.power, p.tid); });
  handle<{ tid: string }>('treaty:break', (p, user) => { const c = ctx(user); hub.breakTreaty(c.g, c.power, p.tid); });
  handle<{ to: Power; text: string }>('pigeon:send', (p, user) => { const c = ctx(user); hub.sendPigeon(c.g, c.power, p.to, p.text); });
});

server.listen(PORT, () => console.log(`Serveur Diplomatie sur http://localhost:${PORT}`));
