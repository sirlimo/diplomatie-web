// Présence des diplomates, espaces fermés, palais, pigeons, traités, émotes et signalisation vocale.
import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  CAPITAL, PALACE_SIZE, PALACE_XZ, POWERS, POWER_INFO, PROV, VOICE_RANGE, defaultPalace, provinceAt, zoneOwner,
  type Avatar, type EmoteKind, type FeedItem, type PalaceConfig, type Pigeon, type Power, type PresencePayload, type Social, type Treaty,
  EMOTES, FLIGHT_MS, PALACE_FLOORS, PALACE_ITEMS,
} from '@diplo/shared';
import type { Game, GameManager } from './games';
import type { User } from './store';

const now = () => Date.now();

export class SocialHub {
  /** gameId -> sid -> avatar */
  private presence = new Map<string, Map<string, Avatar>>();
  private dirty = new Set<string>();
  private pigeonTimers = new Map<string, NodeJS.Timeout>();

  constructor(private io: Server, private games: GameManager) {
    setInterval(() => this.flush(), 100);
    for (const g of games.games.values()) this.schedulePigeons(g);
  }

  // ---------- état social ----------
  social(g: Game): Social {
    g.social ??= { spaces: {}, palaces: {}, treaties: [], pigeons: [], feed: [] };
    return g.social;
  }

  rules(g: Game, p: Power) {
    const s = this.social(g);
    return (s.spaces[p] ??= { closed: false, allowed: [] });
  }

  palace(g: Game, p: Power): PalaceConfig {
    const s = this.social(g);
    return (s.palaces[p] ??= defaultPalace(POWER_INFO[p].name));
  }

  /** Vue filtrée de l'état social pour un joueur (ou spectateur). */
  view(g: Game, me: Power | null) {
    const s = this.social(g);
    return {
      spaces: Object.fromEntries(POWERS.map((p) => {
        const r = s.spaces[p];
        return [p, { closed: !!r?.closed, allowed: p === me ? r?.allowed ?? [] : me && r?.allowed.includes(me) ? [me] : [] }];
      })),
      palaces: Object.fromEntries(POWERS.map((p) => [p, this.palace(g, p)])),
      treaties: s.treaties
        .filter((t) => (me && t.parties.includes(me)) || t.status === 'broken')
        .map((t) => (me && t.parties.includes(me) ? t : { ...t, text: '' })),
      pigeons: s.pigeons.slice(-80).map((pg) => {
        const canRead = me && (pg.from === me || (pg.delivered && pg.to === me) || (pg.interceptedBy === me && pg.delivered));
        return { ...pg, text: canRead ? pg.text : undefined, interceptedBy: me && (pg.interceptedBy === me || pg.from === me) ? pg.interceptedBy : undefined };
      }),
      feed: s.feed.filter((f) => !f.to || (me && f.to.includes(me))).slice(-60),
    };
  }

  private feed(g: Game, item: Omit<FeedItem, 'at'>) {
    const s = this.social(g);
    s.feed.push({ ...item, at: now() });
    if (s.feed.length > 300) s.feed.splice(0, s.feed.length - 300);
    const payload = { gameId: g.id, item: { ...item, at: now() } };
    if (!item.to) { this.io.to(`game:${g.id}`).emit('social:feed', payload); return; }
    void this.io.in(`game:${g.id}`).fetchSockets().then((socks) => {
      for (const s of socks) {
        const p = this.games.powerOf(g, s.data.user?.id);
        if (p && item.to!.includes(p)) s.emit('social:feed', payload);
      }
    });
  }

  private changed(g: Game) {
    this.games.touch(g);
  }

  // ---------- présence ----------
  private avatars(gameId: string) {
    let m = this.presence.get(gameId);
    if (!m) this.presence.set(gameId, (m = new Map()));
    return m;
  }

  private spaceOf(g: Game, a: Pick<Avatar, 'x' | 'z' | 'place'>): string {
    if (a.place !== 'map') return a.place;
    const prov = provinceAt(a.x, a.z);
    if (!prov) return 'map';
    const owner = zoneOwner(g.state, prov);
    if (owner && this.rules(g, owner).closed) return `zone:${owner}`;
    return 'map';
  }

  private mayEnter(g: Game, power: Power, space: string): boolean {
    if (space === 'map') return true;
    const owner = space.split(':')[1] as Power;
    return owner === power || this.rules(g, owner).allowed.includes(power);
  }

  join(socket: Socket, g: Game, user: User | undefined) {
    this.leave(socket);
    const power = this.games.powerOf(g, user?.id);
    socket.data.gameId = g.id;
    if (!power || !user) return;
    const [x, z] = PALACE_XZ[power];
    const a: Avatar = { sid: socket.id, power, name: user.name, x: x + 0.8, z: z + 0.6, rot: 0, place: 'map', space: 'map' };
    a.space = this.spaceOf(g, a);
    this.avatars(g.id).set(socket.id, a);
    this.dirty.add(g.id);
  }

  /** Crée le diplomate d'un joueur qui vient de prendre un siège. */
  ensure(socket: Socket, g: Game) {
    if (this.avatars(g.id).has(socket.id)) return;
    if (this.games.powerOf(g, socket.data.user?.id)) this.join(socket, g, socket.data.user);
  }

  leave(socket: Socket) {
    const gid = socket.data.gameId as string | undefined;
    if (!gid) return;
    this.avatars(gid).delete(socket.id);
    this.io.to(`game:${gid}`).emit('rtc:bye', { sid: socket.id });
    this.dirty.add(gid);
  }

  private me(socket: Socket): { g: Game; a: Avatar } {
    const gid = socket.data.gameId as string | undefined;
    const g = gid ? this.games.games.get(gid) : undefined;
    const a = gid ? this.avatars(gid).get(socket.id) : undefined;
    if (!g || !a) throw new Error('Pas de diplomate dans cette partie');
    return { g, a };
  }

  move(socket: Socket, p: { x: number; z: number; rot: number; y?: number }) {
    const { g, a } = this.me(socket);
    if (![p.x, p.z, p.rot].every(Number.isFinite)) return;
    if (a.flight && now() - a.flight.at < FLIGHT_MS) return; // en plein vol de retour
    a.y = Number.isFinite(p.y) ? Math.max(0, Math.min(3, p.y as number)) : 0;
    if (a.place === 'map') {
      const x = Math.max(-24, Math.min(25, p.x)), z = Math.max(-23, Math.min(22, p.z));
      const space = this.spaceOf(g, { x, z, place: 'map' });
      if (space !== a.space && !this.mayEnter(g, a.power, space)) {
        const owner = space.split(':')[1] as Power;
        socket.emit('avatar:blocked', { owner, x: a.x, z: a.z });
        return;
      }
      a.x = x; a.z = z; a.space = space;
    } else {
      a.x = Math.max(-PALACE_SIZE.w / 2 + 0.4, Math.min(PALACE_SIZE.w / 2 - 0.4, p.x));
      a.z = Math.max(-PALACE_SIZE.d / 2 + 0.4, Math.min(PALACE_SIZE.d / 2 + 0.6, p.z));
    }
    a.rot = p.rot;
    this.dirty.add(g.id);
  }

  emote(socket: Socket, kind: EmoteKind) {
    const { g, a } = this.me(socket);
    if (!EMOTES.some((e) => e.kind === kind)) return;
    a.emote = { kind, at: now() };
    this.dirty.add(g.id);
  }

  voiceState(socket: Socket, s: { mic: boolean; speaking: boolean }) {
    const { g, a } = this.me(socket);
    a.mic = !!s.mic; a.speaking = !!s.speaking;
    this.dirty.add(g.id);
  }

  enterPalace(socket: Socket, owner: Power) {
    const { g, a } = this.me(socket);
    if (!POWERS.includes(owner)) throw new Error('Palais inconnu');
    if (!this.mayEnter(g, a.power, `palace:${owner}`)) throw new Error('Il faut être invité ou frapper à la porte');
    const [px, pz] = PALACE_XZ[owner];
    if (a.place === 'map' && Math.hypot(a.x - px, a.z - pz) > 2.5) throw new Error('Approche-toi du palais');
    a.place = `palace:${owner}`;
    a.space = a.place;
    a.x = 0; a.z = PALACE_SIZE.d / 2 - 0.8; a.rot = Math.PI;
    if (owner !== a.power) {
      // Espionnage léger : tout le monde voit qui entre dans un palais
      this.feed(g, { kind: 'spy', text: `🕵️ Un diplomate ${POWER_INFO[a.power].adj} (${a.name}) entre dans le palais de ${POWER_INFO[owner].name}.` });
    }
    this.dirty.add(g.id);
  }

  exitPalace(socket: Socket) {
    const { g, a } = this.me(socket);
    if (a.place === 'map') return;
    const owner = a.place.split(':')[1] as Power;
    const [px, pz] = PALACE_XZ[owner];
    a.place = 'map';
    a.x = px + 0.9; a.z = pz + 0.9;
    a.space = this.spaceOf(g, a);
    this.dirty.add(g.id);
  }

  private expelIfNeeded(g: Game) {
    for (const [sid, a] of this.avatars(g.id)) {
      const space = a.place === 'map' ? this.spaceOf(g, a) : a.place;
      if (!this.mayEnter(g, a.power, space)) {
        const [x, z] = PALACE_XZ[a.power];
        // le diplomate expulsé rentre chez lui en avion
        const from = a.place === 'map' ? { fx: a.x, fz: a.z } : { fx: PALACE_XZ[a.place.split(':')[1] as Power][0], fz: PALACE_XZ[a.place.split(':')[1] as Power][1] };
        a.flight = { ...from, at: now() };
        a.place = 'map'; a.x = x + 0.8; a.z = z + 0.6; a.y = 0;
        a.space = this.spaceOf(g, a);
        this.io.to(sid).emit('avatar:teleport', { x: a.x, z: a.z, place: 'map', flight: a.flight, reason: '✈️ Expulsé ! Ton diplomate rentre au pays en avion.' });
      } else a.space = space;
    }
    this.dirty.add(g.id);
  }

  // ---------- espaces ----------
  setClosed(g: Game, power: Power, closed: boolean) {
    const r = this.rules(g, power);
    r.closed = closed;
    this.feed(g, { kind: 'space', text: closed ? `🔒 ${POWER_INFO[power].name} ferme ses frontières aux diplomates.` : `🔓 ${POWER_INFO[power].name} rouvre ses frontières.` });
    this.expelIfNeeded(g);
    this.changed(g);
  }

  invite(g: Game, power: Power, guest: Power, on: boolean) {
    const r = this.rules(g, power);
    r.allowed = r.allowed.filter((p) => p !== guest);
    if (on) {
      r.allowed.push(guest);
      this.feed(g, { kind: 'space', text: `✉️ ${POWER_INFO[power].name} t'invite dans son espace et son palais.`, to: [guest] });
    } else this.expelIfNeeded(g);
    this.changed(g);
  }

  knock(g: Game, visitor: Power, owner: Power, name: string) {
    for (const [sid, a] of this.avatars(g.id)) {
      if (a.power === owner) this.io.to(sid).emit('space:knock', { from: visitor, name });
    }
    this.feed(g, { kind: 'space', text: `🚪 ${POWER_INFO[visitor].name} frappe à ta porte.`, to: [owner] });
  }

  // ---------- palais ----------
  savePalace(g: Game, power: Power, cfg: PalaceConfig) {
    const clean: PalaceConfig = {
      name: String(cfg.name ?? '').slice(0, 60) || defaultPalace(POWER_INFO[power].name).name,
      wall: /^#[0-9a-f]{6}$/i.test(cfg.wall) ? cfg.wall : '#8c2f39',
      floor: PALACE_FLOORS.includes(cfg.floor) ? cfg.floor : 'parquet',
      items: (Array.isArray(cfg.items) ? cfg.items : []).slice(0, 40)
        .filter((i) => PALACE_ITEMS.some((k) => k.kind === i.kind) && Number.isFinite(i.x) && Number.isFinite(i.z))
        .map((i) => ({ kind: i.kind, x: clamp(i.x, -5.6, 5.6), z: clamp(i.z, -4.2, 4.2), rot: Number(i.rot) || 0 })),
    };
    this.social(g).palaces[power] = clean;
    this.changed(g);
  }

  // ---------- traités ----------
  propose(g: Game, from: Power, t: { title: string; text: string; parties: Power[] }) {
    const parties = [...new Set([from, ...(t.parties ?? []).filter((p) => POWERS.includes(p))])];
    if (parties.length < 2) throw new Error('Un traité se signe à deux au moins');
    const treaty: Treaty = {
      id: crypto.randomBytes(4).toString('hex'),
      title: String(t.title ?? '').slice(0, 80) || 'Traité sans nom',
      text: String(t.text ?? '').slice(0, 2000),
      parties, signed: [from], status: 'proposed', createdBy: from, createdAt: now(),
    };
    this.social(g).treaties.push(treaty);
    this.feed(g, { kind: 'treaty', text: `📜 ${POWER_INFO[from].name} propose le traité « ${treaty.title} ».`, to: parties });
    this.changed(g);
  }

  sign(g: Game, p: Power, id: string) {
    const t = this.social(g).treaties.find((x) => x.id === id);
    if (!t || !t.parties.includes(p) || t.status !== 'proposed') throw new Error('Traité introuvable');
    if (!t.signed.includes(p)) t.signed.push(p);
    if (t.parties.every((x) => t.signed.includes(x))) {
      t.status = 'signed';
      this.feed(g, { kind: 'treaty', text: `🖋️ Le traité « ${t.title} » est signé et scellé.`, to: t.parties });
    }
    this.changed(g);
  }

  breakTreaty(g: Game, p: Power, id: string) {
    const t = this.social(g).treaties.find((x) => x.id === id);
    if (!t || !t.parties.includes(p) || t.status === 'broken') throw new Error('Traité introuvable');
    if (t.status === 'proposed') {
      // simple retrait d'une proposition
      this.social(g).treaties = this.social(g).treaties.filter((x) => x !== t);
    } else {
      t.status = 'broken';
      t.brokenBy = p;
      const others = t.parties.filter((x) => x !== p).map((x) => POWER_INFO[x].name).join(', ');
      this.feed(g, { kind: 'treaty', text: `💔 Scandale ! ${POWER_INFO[p].name} rompt le traité « ${t.title} » qui la liait à ${others}.` });
    }
    this.changed(g);
  }

  // ---------- pigeons ----------
  sendPigeon(g: Game, from: Power, to: Power, text: string) {
    if (!POWERS.includes(to) || to === from) throw new Error('Destinataire inconnu');
    const msg = String(text ?? '').trim().slice(0, 1000);
    if (!msg) throw new Error('Message vide');
    const a = PALACE_XZ[from], b = PALACE_XZ[to];
    const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const duration = clamp(dist * 3000, 10_000, 90_000);
    const pg: Pigeon = { id: crypto.randomBytes(4).toString('hex'), from, to, text: msg, sentAt: now(), arrivesAt: now() + duration, path: [a, b], delivered: false };
    if (g.options?.pigeonInterception) {
      const crossed = new Set<Power>();
      for (let i = 1; i < 20; i++) {
        const t = i / 20;
        const prov = provinceAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
        if (!prov) continue;
        const occ = g.state.units.find((u) => u.loc.split('/')[0] === prov && PROV[prov]);
        if (occ && occ.power !== from && occ.power !== to) crossed.add(occ.power);
      }
      for (const p of crossed) if (Math.random() < 0.3) { pg.interceptedBy = p; break; }
    }
    this.social(g).pigeons.push(pg);
    if (this.social(g).pigeons.length > 400) this.social(g).pigeons.splice(0, 100);
    this.feed(g, { kind: 'pigeon', text: `🕊️ Un pigeon s'envole de ${PROV[CAPITAL[from]].name} vers ${PROV[CAPITAL[to]].name}.` });
    this.schedulePigeons(g);
    this.changed(g);
  }

  private schedulePigeons(g: Game) {
    for (const pg of this.social(g).pigeons) {
      if (pg.delivered || this.pigeonTimers.has(pg.id)) continue;
      this.pigeonTimers.set(pg.id, setTimeout(() => {
        this.pigeonTimers.delete(pg.id);
        pg.delivered = true;
        this.feed(g, { kind: 'pigeon', text: `🕊️ Un pigeon de ${POWER_INFO[pg.from].name} est arrivé : « ${pg.text!.slice(0, 80)}${pg.text!.length > 80 ? '…' : ''} »`, to: [pg.to] });
        if (pg.interceptedBy) {
          this.feed(g, { kind: 'pigeon', text: `🦅 Tes soldats ont intercepté un pigeon de ${POWER_INFO[pg.from].name} pour ${POWER_INFO[pg.to].name} : « ${pg.text} »`, to: [pg.interceptedBy] });
        }
        this.changed(g);
      }, Math.max(0, pg.arrivesAt - now())));
    }
  }

  // ---------- diffusion ----------
  private async flush() {
    for (const gid of this.dirty) {
      this.dirty.delete(gid);
      const g = this.games.games.get(gid);
      if (!g) continue;
      const all = [...this.avatars(gid).values()];
      const palaceCounts: Partial<Record<Power, number>> = {};
      for (const a of all) if (a.place !== 'map') { const o = a.place.split(':')[1] as Power; palaceCounts[o] = (palaceCounts[o] ?? 0) + 1; }
      const sockets = await this.io.in(`game:${gid}`).fetchSockets();
      for (const s of sockets) {
        const mine = this.avatars(gid).get(s.id);
        const myPower = mine?.power ?? this.games.powerOf(g, s.data.user?.id);
        const visible = all.filter((a) => {
          if (a.sid === s.id || a.space === 'map') return true;
          if (mine && a.space === mine.space) return true;
          return a.space === `zone:${myPower}`; // on voit qui est chez soi
        });
        const payload: PresencePayload = { avatars: visible, palaceCounts, roster: all.map((a) => ({ sid: a.sid, power: a.power, speaking: !!a.speaking })) };
        s.emit('presence', payload);
      }
    }
  }

  /** Les deux diplomates peuvent-ils se parler ? (mêmes lieu et espace, assez proches sur la carte) */
  canTalk(gid: string, a: string, b: string): boolean {
    const m = this.avatars(gid);
    const x = m.get(a), y = m.get(b);
    if (!x || !y || x.space !== y.space) return false;
    if (x.place !== 'map') return true;
    return Math.hypot(x.x - y.x, x.z - y.z) <= VOICE_RANGE + 1;
  }
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, Number(v) || 0));
}
