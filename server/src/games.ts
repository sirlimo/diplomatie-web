// Gestion des parties : salons, sièges, ordres secrets, échéances, bots, historique.
import crypto from 'node:crypto';
import {
  POWERS, botOrders, initialState, phaseName, powersToAct, processPhase, provOf, writeJournal,
  type GameState, type Order, type PhaseRecord, type Power, type Social,
} from '@diplo/shared';
import { loadGames, saveGame, type User } from './store';

export type DeadlineConfig =
  | { mode: 'none' } // la phase passe quand tout le monde a validé
  | { mode: 'timer'; movement: number; retreat: number; adjust: number }; // minutes

export interface Seat { userId?: string; name: string; bot: boolean; avatar?: string }

export interface Game {
  id: string;
  name: string;
  createdBy: string;
  createdAt: number;
  visibility: 'public' | 'private';
  inviteCode: string;
  deadline: DeadlineConfig;
  status: 'lobby' | 'active' | 'finished';
  seats: Partial<Record<Power, Seat>>;
  state: GameState;
  orders: Partial<Record<Power, Order[]>>;
  ready: Power[];
  deadlineAt?: number;
  history: PhaseRecord[];
  drawVotes: Power[];
  result?: { winner?: Power; draw?: Power[] };
  options?: { pigeonInterception: boolean };
  social?: Social;
}

/** Ce qu'un client a le droit de voir (les ordres des autres restent secrets). */
export interface GameView extends Omit<Game, 'orders' | 'inviteCode' | 'social'> {
  social?: unknown;
  myPower: Power | null;
  myOrders: Order[];
  inviteCode?: string;
  toAct: Power[];
}

type Listener = (game: Game, event: { type: 'state' } | { type: 'resolved'; record: PhaseRecord }) => void;

export class GameManager {
  games = new Map<string, Game>();
  private timers = new Map<string, NodeJS.Timeout>();
  /** Branché par le serveur : vue filtrée de l'état social. */
  socialView: (g: Game, me: Power | null) => unknown = () => undefined;
  constructor(private onChange: Listener) {
    for (const g of loadGames<Game>()) {
      this.games.set(g.id, g);
      if (g.status === 'active') this.schedule(g);
    }
  }

  list(user?: User) {
    return [...this.games.values()]
      .filter((g) => g.visibility === 'public' || (user && Object.values(g.seats).some((s) => s?.userId === user.id)) || g.createdBy === user?.id)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((g) => ({
        id: g.id, name: g.name, status: g.status, visibility: g.visibility, deadline: g.deadline,
        phase: phaseName(g.state), seats: Object.fromEntries(POWERS.map((p) => [p, g.seats[p] ? { name: g.seats[p]!.name, bot: g.seats[p]!.bot } : null])),
        mine: !!user && Object.values(g.seats).some((s) => s?.userId === user.id),
        result: g.result,
      }));
  }

  create(user: User, opts: { name: string; visibility: 'public' | 'private'; deadline: DeadlineConfig; pigeonInterception?: boolean }): Game {
    const g: Game = {
      id: crypto.randomBytes(5).toString('hex'),
      name: opts.name.slice(0, 60) || 'Partie sans nom',
      createdBy: user.id,
      createdAt: Date.now(),
      visibility: opts.visibility,
      inviteCode: crypto.randomBytes(4).toString('hex'),
      deadline: sanitizeDeadline(opts.deadline),
      status: 'lobby',
      seats: {},
      state: initialState(),
      orders: {},
      ready: [],
      history: [],
      drawVotes: [],
      options: { pigeonInterception: !!opts.pigeonInterception },
    };
    this.games.set(g.id, g);
    this.persist(g);
    return g;
  }

  powerOf(g: Game, userId?: string): Power | null {
    if (!userId) return null;
    return (POWERS.find((p) => g.seats[p]?.userId === userId) as Power | undefined) ?? null;
  }

  view(g: Game, user?: User): GameView {
    const myPower = this.powerOf(g, user?.id);
    const { orders, inviteCode, social, ...rest } = g;
    return {
      ...rest,
      social: this.socialView(g, myPower),
      myPower,
      myOrders: myPower ? orders[myPower] ?? [] : [],
      inviteCode: myPower || g.createdBy === user?.id ? inviteCode : undefined,
      toAct: g.status === 'active' ? powersToAct(g.state) : [],
    };
  }

  join(g: Game, user: User, power: Power | 'random', code?: string) {
    if (g.status !== 'lobby') throw new Error('La partie a déjà commencé');
    if (g.visibility === 'private' && code !== g.inviteCode && g.createdBy !== user.id) throw new Error('Code d\'invitation requis');
    if (this.powerOf(g, user.id)) this.leave(g, user);
    const free = POWERS.filter((p) => !g.seats[p] || g.seats[p]!.bot);
    const p = power === 'random' ? free[Math.floor(Math.random() * free.length)] : power;
    if (!p || !free.includes(p)) throw new Error('Cette puissance est déjà prise');
    g.seats[p] = { userId: user.id, name: user.name, bot: false, avatar: user.avatar };
    this.changed(g);
    return p;
  }

  leave(g: Game, user: User) {
    if (g.status !== 'lobby') throw new Error('Impossible de quitter une partie en cours');
    for (const p of POWERS) if (g.seats[p]?.userId === user.id) delete g.seats[p];
    this.changed(g);
  }

  setBot(g: Game, user: User, power: Power, on: boolean) {
    if (g.createdBy !== user.id) throw new Error('Seul le créateur peut gérer les bots');
    if (g.status !== 'lobby') throw new Error('La partie a déjà commencé');
    if (on && !g.seats[power]) g.seats[power] = { name: `Bot ${power}`, bot: true };
    if (!on && g.seats[power]?.bot) delete g.seats[power];
    this.changed(g);
  }

  start(g: Game, user: User) {
    if (g.createdBy !== user.id) throw new Error('Seul le créateur peut lancer la partie');
    if (g.status !== 'lobby') throw new Error('Déjà lancée');
    if (!POWERS.some((p) => g.seats[p] && !g.seats[p]!.bot)) throw new Error('Il faut au moins un joueur humain');
    for (const p of POWERS) if (!g.seats[p]) g.seats[p] = { name: `Bot ${p}`, bot: true };
    g.status = 'active';
    this.beginPhase(g);
  }

  submit(g: Game, user: User, orders: Order[], ready: boolean) {
    const p = this.powerOf(g, user.id);
    if (!p) throw new Error('Tu ne joues pas dans cette partie');
    if (g.status !== 'active') throw new Error('La partie n\'est pas en cours');
    g.orders[p] = sanitizeOrders(g.state, p, orders);
    g.ready = g.ready.filter((x) => x !== p);
    if (ready) g.ready.push(p);
    this.changed(g);
    this.maybeResolve(g);
  }

  voteDraw(g: Game, user: User, on: boolean) {
    const p = this.powerOf(g, user.id);
    if (!p || g.status !== 'active') return;
    g.drawVotes = g.drawVotes.filter((x) => x !== p);
    if (on) g.drawVotes.push(p);
    const alive = POWERS.filter((x) => g.state.units.some((u) => u.power === x) || Object.values(g.state.centers).includes(x));
    const humans = alive.filter((x) => !g.seats[x]?.bot);
    if (humans.length && humans.every((x) => g.drawVotes.includes(x))) {
      g.status = 'finished';
      g.result = { draw: alive };
      clearTimeout(this.timers.get(g.id));
    }
    this.changed(g);
  }

  private beginPhase(g: Game) {
    g.orders = {};
    g.ready = [];
    const toAct = powersToAct(g.state);
    // Les bots jouent tout de suite
    for (const p of toAct) {
      if (g.seats[p]?.bot) {
        g.orders[p] = botOrders(g.state, p);
        g.ready.push(p);
      }
    }
    if (g.deadline.mode === 'timer') {
      const min = g.state.phase === 'M' ? g.deadline.movement : g.state.phase === 'R' ? g.deadline.retreat : g.deadline.adjust;
      g.deadlineAt = Date.now() + min * 60_000;
    } else g.deadlineAt = undefined;
    this.schedule(g);
    this.changed(g);
    this.maybeResolve(g);
  }

  private schedule(g: Game) {
    clearTimeout(this.timers.get(g.id));
    if (g.status === 'active' && g.deadlineAt) {
      const ms = Math.max(0, g.deadlineAt - Date.now());
      this.timers.set(g.id, setTimeout(() => this.resolve(g), Math.min(ms, 2 ** 31 - 1)));
    }
  }

  private maybeResolve(g: Game) {
    if (g.status !== 'active') return;
    const toAct = powersToAct(g.state);
    if (toAct.every((p) => g.ready.includes(p))) {
      // petite pause pour laisser les clients afficher « tout le monde a validé »
      setTimeout(() => this.resolve(g), 600);
    }
  }

  private resolving = new Set<string>();
  resolve(g: Game) {
    if (g.status !== 'active' || this.resolving.has(g.id)) return;
    this.resolving.add(g.id);
    try {
      const before = g.state;
      const outcome = processPhase(before, g.orders);
      const record: PhaseRecord = {
        name: phaseName(before),
        state: before,
        orders: outcome.orders,
        journal: writeJournal(before, outcome.orders, outcome.next),
      };
      g.history.push(record);
      g.state = outcome.next;
      g.drawVotes = [];
      this.onChange(g, { type: 'resolved', record });
      if (g.state.winner) {
        g.status = 'finished';
        g.result = { winner: g.state.winner };
        clearTimeout(this.timers.get(g.id));
        this.changed(g);
      } else {
        this.beginPhase(g);
      }
    } finally {
      this.resolving.delete(g.id);
    }
  }

  /** Signale un changement venu d'ailleurs (social). */
  touch(g: Game) {
    this.changed(g);
  }

  private changed(g: Game) {
    this.persist(g);
    this.onChange(g, { type: 'state' });
  }

  private persist(g: Game) {
    saveGame(g.id, g);
  }
}

function sanitizeDeadline(d: DeadlineConfig): DeadlineConfig {
  if (d?.mode !== 'timer') return { mode: 'none' };
  const clamp = (n: number, def: number) => Math.min(60 * 24 * 7, Math.max(1, Number(n) || def));
  return { mode: 'timer', movement: clamp(d.movement, 15), retreat: clamp(d.retreat, 5), adjust: clamp(d.adjust, 5) };
}

/** Ne garde que des ordres bien formés, pour ses propres unités. */
function sanitizeOrders(state: GameState, power: Power, orders: Order[]): Order[] {
  if (!Array.isArray(orders)) return [];
  const str = (v: unknown) => typeof v === 'string' && /^[a-z]{3}(\/(nc|sc|ec))?$/.test(v);
  const out: Order[] = [];
  const seen = new Set<string>();
  for (const o of orders.slice(0, 40)) {
    if (!o || typeof o !== 'object') continue;
    if (o.type === 'W') { out.push({ type: 'W' }); continue; }
    if (!str((o as { loc: string }).loc)) continue;
    const loc = (o as { loc: string }).loc;
    if (state.phase === 'M' || state.phase === 'R') {
      const own = state.phase === 'M'
        ? state.units.some((u) => u.power === power && provOf(u.loc) === provOf(loc))
        : state.dislodged.some((d) => d.unit.power === power && provOf(d.unit.loc) === provOf(loc));
      if (!own || seen.has(provOf(loc))) continue;
      seen.add(provOf(loc));
    }
    switch (o.type) {
      case 'H': case 'D': out.push({ type: o.type, loc }); break;
      case 'M': if (str(o.to)) out.push({ type: 'M', loc, to: o.to, viaConvoy: !!o.viaConvoy || undefined }); break;
      case 'R': if (str(o.to)) out.push({ type: 'R', loc, to: o.to }); break;
      case 'S': if (str(o.target) && (o.to === undefined || str(o.to))) out.push({ type: 'S', loc, target: o.target, to: o.to }); break;
      case 'C': if (str(o.from) && str(o.to)) out.push({ type: 'C', loc, from: o.from, to: o.to }); break;
      case 'B': if (o.unit === 'A' || o.unit === 'F') out.push({ type: 'B', loc, unit: o.unit }); break;
    }
  }
  return out;
}
