import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import { POWERS, type Order, type Power } from '@diplo/shared';
import { mountAuth, userFromCookieHeader } from './auth';
import { GameManager, type DeadlineConfig } from './games';
import type { User } from './store';

const PORT = Number(process.env.PORT ?? 3001);
const app = express();
app.use(express.json({ limit: '100kb' }));
mountAuth(app);
app.get('/health', (_req, res) => res.json({ ok: true }));

// En production, le serveur sert aussi le client compilé
const clientDist = path.resolve(import.meta.dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!auth|socket\.io).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, credentials: true } });

const userOf = (s: Socket): User | undefined => s.data.user;

const games = new GameManager(async (g, ev) => {
  const sockets = await io.in(`game:${g.id}`).fetchSockets();
  if (ev.type === 'resolved') io.to(`game:${g.id}`).emit('phase:resolved', { gameId: g.id, record: ev.record, next: g.state });
  for (const s of sockets) s.emit('game:state', games.view(g, s.data.user));
  broadcastLobby();
});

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
    ack?.({ ok: true, game: games.view(g, userOf(socket)) });
  });

  handle<{ name: string; visibility: 'public' | 'private'; deadline: DeadlineConfig; power?: Power | 'random' }>('game:create', (p, user) => {
    const g = games.create(user, p);
    games.join(g, user, p.power ?? 'random');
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
  handle<{ id: string; on: boolean }>('game:draw', (p, user) => games.voteDraw(gameOf(p.id), user, !!p.on));
});

server.listen(PORT, () => console.log(`Serveur Diplomatie sur http://localhost:${PORT}`));
