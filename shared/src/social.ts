// Diplomatie incarnée : espaces, palais, pigeons, traités, émotes, présence.
import type { Power } from './map';

export type PalaceItemKind =
  | 'table' | 'globe' | 'bookshelf' | 'plant' | 'flag' | 'rug' | 'fireplace' | 'portrait' | 'throne' | 'chandelier' | 'statue' | 'sofa';

export const PALACE_ITEMS: { kind: PalaceItemKind; label: string; icon: string }[] = [
  { kind: 'table', label: 'Table de négociation', icon: '🪑' },
  { kind: 'globe', label: 'Globe terrestre', icon: '🌍' },
  { kind: 'bookshelf', label: 'Bibliothèque', icon: '📚' },
  { kind: 'plant', label: 'Palmier en pot', icon: '🪴' },
  { kind: 'flag', label: 'Drapeau', icon: '🚩' },
  { kind: 'rug', label: 'Tapis', icon: '🟥' },
  { kind: 'fireplace', label: 'Cheminée', icon: '🔥' },
  { kind: 'portrait', label: 'Portrait', icon: '🖼️' },
  { kind: 'throne', label: 'Trône', icon: '👑' },
  { kind: 'chandelier', label: 'Lustre', icon: '🕯️' },
  { kind: 'statue', label: 'Statue', icon: '🗿' },
  { kind: 'sofa', label: 'Canapé', icon: '🛋️' },
];

export const PALACE_WALLS = ['#8c2f39', '#2f4b7c', '#2e6b4f', '#6b4f8c', '#c9a15b', '#e8dcc4', '#3b3b3b'];
export const PALACE_FLOORS = ['parquet', 'marbre', 'damier', 'pierre'] as const;
export type PalaceFloor = (typeof PALACE_FLOORS)[number];
export const PALACE_SIZE = { w: 12, d: 9 }; // dimensions intérieures (x de -6 à 6, z de -4.5 à 4.5)

export interface PalaceItem { kind: PalaceItemKind; x: number; z: number; rot: number }
export interface PalaceConfig { name: string; wall: string; floor: PalaceFloor; items: PalaceItem[] }

export function defaultPalace(powerName: string): PalaceConfig {
  return {
    name: `Palais des congrès — ${powerName}`,
    wall: '#8c2f39',
    floor: 'parquet',
    items: [
      { kind: 'rug', x: 0, z: 0, rot: 0 },
      { kind: 'table', x: 0, z: 0, rot: 0 },
      { kind: 'flag', x: -5, z: -3.8, rot: 0 },
      { kind: 'fireplace', x: 0, z: -4.1, rot: 0 },
      { kind: 'plant', x: 5.2, z: -3.7, rot: 0 },
      { kind: 'chandelier', x: 0, z: 0, rot: 0 },
    ],
  };
}

export interface SpaceRules {
  closed: boolean; // espace (territoire) fermé
  allowed: Power[]; // puissances autorisées (invitées ou acceptées à la porte) — vaut aussi pour le palais
}

export interface Treaty {
  id: string;
  title: string;
  text: string;
  parties: Power[];
  signed: Power[];
  status: 'proposed' | 'signed' | 'broken';
  brokenBy?: Power;
  createdBy: Power;
  createdAt: number;
}

export interface Pigeon {
  id: string;
  from: Power;
  to: Power;
  text?: string; // absent si on n'a pas le droit de le lire
  sentAt: number;
  arrivesAt: number;
  path: [number, number][]; // départ, arrivée (x, z)
  interceptedBy?: Power;
  delivered: boolean;
}

export interface FeedItem {
  at: number;
  kind: 'spy' | 'treaty' | 'pigeon' | 'space' | 'info';
  text: string;
  to?: Power[]; // absent = public
}

export interface Social {
  spaces: Partial<Record<Power, SpaceRules>>;
  palaces: Partial<Record<Power, PalaceConfig>>;
  treaties: Treaty[];
  pigeons: Pigeon[];
  feed: FeedItem[];
}

export const emptySocial = (): Social => ({ spaces: {}, palaces: {}, treaties: [], pigeons: [], feed: [] });

export type EmoteKind = 'wave' | 'handshake' | 'punch' | 'bow' | 'laugh' | 'cheers' | 'angry' | 'think';
export const EMOTES: { kind: EmoteKind; icon: string; label: string }[] = [
  { kind: 'wave', icon: '👋', label: 'Saluer' },
  { kind: 'handshake', icon: '🤝', label: 'Poignée de main' },
  { kind: 'bow', icon: '🙇', label: 'Révérence' },
  { kind: 'cheers', icon: '🥂', label: 'Trinquer' },
  { kind: 'laugh', icon: '😂', label: 'Rire' },
  { kind: 'think', icon: '🤔', label: 'Réfléchir' },
  { kind: 'angry', icon: '😠', label: 'Colère' },
  { kind: 'punch', icon: '👊', label: 'Coup de poing sur la table' },
];

export type Place = 'map' | `palace:${Power}`;

export interface Avatar {
  sid: string;
  power: Power;
  name: string;
  x: number;
  z: number;
  rot: number;
  place: Place;
  space: string; // 'map' | 'zone:FRA' | 'palace:FRA'
  emote?: { kind: EmoteKind; at: number };
  /** Hauteur du saut (0 au sol). */
  y?: number;
  /** Retour en avion après une expulsion : de (fx, fz) vers (x, z), parti à `at`. */
  flight?: { fx: number; fz: number; at: number };
  speaking?: boolean;
  mic?: boolean;
}

export interface PresencePayload {
  avatars: Avatar[];
  palaceCounts: Partial<Record<Power, number>>;
  /** Tous les diplomates connectés (sans leur position) : pour la conférence de presse, que tout le monde entend. */
  roster?: { sid: string; power: Power; speaking?: boolean }[];
}

/** Distance maximale d'écoute sur la carte (unités monde). */
export const VOICE_RANGE = 6;

/** Durée du vol de retour d'un diplomate expulsé (ms). */
export const FLIGHT_MS = 4000;

/** Personnage en carton d'un joueur : la découpe choisie et les accessoires collés dessus. */
export interface PuppetSticker { id: string; x: number; y: number; s: number; r: number }
export interface PuppetCfg { char: string; stickers: PuppetSticker[] }

/** Nettoie un personnage reçu d'un client (identifiants courts, nombres bornés). */
export function sanitizePuppet(p: unknown): PuppetCfg | null {
  const o = p as Partial<PuppetCfg> | null;
  if (!o || typeof o.char !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(o.char)) return null;
  const num = (v: unknown, a: number, b: number, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
  const stickers = (Array.isArray(o.stickers) ? o.stickers : []).slice(0, 40)
    .filter((s) => s && typeof s.id === 'string' && /^[a-z0-9_-]{1,32}$/.test(s.id))
    .map((s) => ({ id: s.id, x: num(s.x, -900, 900), y: num(s.y, -300, 1400), s: num(s.s, 0.3, 3, 1), r: num(s.r, -7, 7) }));
  return { char: o.char, stickers };
}
