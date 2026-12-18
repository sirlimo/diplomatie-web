// Persistance simple en fichiers JSON (data/). Suffisant pour jouer entre amis ;
// remplaçable plus tard par une base (Postgres gratuit type Neon/Supabase).
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data');
fs.mkdirSync(path.join(DATA_DIR, 'games'), { recursive: true });

export interface User {
  id: string; // ex. "google:1234", "discord:5678", "guest:abcd"
  name: string;
  avatar?: string;
  provider: 'google' | 'discord' | 'guest';
  createdAt: number;
}

const usersFile = path.join(DATA_DIR, 'users.json');
let users: Record<string, User> = fs.existsSync(usersFile) ? JSON.parse(fs.readFileSync(usersFile, 'utf8')) : {};

export function getUser(id: string): User | undefined {
  return users[id];
}

export function saveUser(u: User) {
  users[u.id] = u;
  writeAtomic(usersFile, JSON.stringify(users, null, 1));
}

export function loadGames<T>(): T[] {
  const dir = path.join(DATA_DIR, 'games');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}

const pending = new Map<string, NodeJS.Timeout>();
/** Sauvegarde différée (regroupe les écritures rapprochées). */
export function saveGame(id: string, data: unknown) {
  clearTimeout(pending.get(id));
  pending.set(id, setTimeout(() => {
    pending.delete(id);
    writeAtomic(path.join(DATA_DIR, 'games', `${id}.json`), JSON.stringify(data));
  }, 200));
}

function writeAtomic(file: string, content: string) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}
