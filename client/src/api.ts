import { io } from 'socket.io-client';
import type { FeedItem, GameState, Order, PalaceConfig, PhaseRecord, Pigeon, Power, PuppetCfg, Treaty } from '@diplo/shared';

export const socket = io({ withCredentials: true, autoConnect: false });

export interface Me { id: string; name: string; avatar?: string; provider: string }
export interface AuthInfo { user: Me | null; providers: { google: boolean; discord: boolean; guest: boolean } }

export async function fetchMe(): Promise<AuthInfo> {
  return fetch('/auth/me', { credentials: 'include' }).then((r) => r.json());
}

export async function guestLogin(name: string): Promise<Me> {
  const r = await fetch('/auth/guest', {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
  }).then((r) => r.json());
  if (r.error) throw new Error(r.error);
  return r.user;
}

export async function logout() {
  await fetch('/auth/logout', { method: 'POST', credentials: 'include' });
}

export function call<T = Record<string, unknown>>(event: string, payload?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    socket.emit(event, payload, (r: { ok: boolean; error?: string } & T) => (r.ok ? resolve(r) : reject(new Error(r.error))));
  });
}

export type DeadlineConfig = { mode: 'none' } | { mode: 'timer'; movement: number; retreat: number; adjust: number };
export interface Seat { userId?: string; name: string; bot: boolean; avatar?: string }

export interface GameView {
  id: string;
  name: string;
  createdBy: string;
  createdAt: number;
  visibility: 'public' | 'private';
  inviteCode?: string;
  deadline: DeadlineConfig;
  status: 'lobby' | 'active' | 'finished';
  seats: Partial<Record<Power, Seat>>;
  state: GameState;
  ready: Power[];
  deadlineAt?: number;
  history: PhaseRecord[];
  drawVotes: Power[];
  result?: { winner?: Power; draw?: Power[] };
  myPower: Power | null;
  myOrders: Order[];
  toAct: Power[];
  options?: { pigeonInterception: boolean; sandbox?: boolean };
  social?: SocialView;
  /** personnages en carton des joueurs, par puissance */
  puppets?: Partial<Record<Power, PuppetCfg>>;
}

export interface SocialView {
  spaces: Record<Power, { closed: boolean; allowed: Power[] }>;
  palaces: Record<Power, PalaceConfig>;
  treaties: Treaty[];
  pigeons: Pigeon[];
  feed: FeedItem[];
}

export interface LobbyGame {
  id: string;
  name: string;
  status: GameView['status'];
  visibility: GameView['visibility'];
  deadline: DeadlineConfig;
  phase: string;
  seats: Record<Power, { name: string; bot: boolean } | null>;
  mine: boolean;
  result?: GameView['result'];
}
