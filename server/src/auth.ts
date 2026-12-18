// Connexion : Google et Discord (OAuth 2), plus un mode « invité » pour tester sans configuration.
import crypto from 'node:crypto';
import { parse as parseCookie } from 'cookie';
import type { Express, Request, Response } from 'express';
import { getUser, saveUser, type User } from './store';

const SECRET = process.env.SESSION_SECRET ?? 'dev-secret-a-changer';
const PUBLIC_URL = (process.env.PUBLIC_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const COOKIE = 'diplo_sid';

const providers = {
  google: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'openid profile',
    id: process.env.GOOGLE_CLIENT_ID,
    secret: process.env.GOOGLE_CLIENT_SECRET,
  } : null,
  discord: process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET ? {
    authorize: 'https://discord.com/oauth2/authorize',
    token: 'https://discord.com/api/oauth2/token',
    scope: 'identify',
    id: process.env.DISCORD_CLIENT_ID,
    secret: process.env.DISCORD_CLIENT_SECRET,
  } : null,
};

export const guestAllowed = process.env.ALLOW_GUEST !== '0';

const sign = (v: string) => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');

export function sessionToken(userId: string) {
  const v = Buffer.from(userId).toString('base64url');
  return `${v}.${sign(v)}`;
}

export function userFromToken(token: string | undefined): User | undefined {
  if (!token) return undefined;
  const [v, s] = token.split('.');
  if (!v || !s) return undefined;
  const expected = sign(v);
  if (s.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected))) return undefined;
  return getUser(Buffer.from(v, 'base64url').toString());
}

export function userFromCookieHeader(header: string | undefined): User | undefined {
  if (!header) return undefined;
  return userFromToken(parseCookie(header)[COOKIE]);
}

function setSession(res: Response, user: User) {
  res.cookie(COOKIE, sessionToken(user.id), {
    httpOnly: true, sameSite: 'lax', secure: PUBLIC_URL.startsWith('https'), maxAge: 1000 * 60 * 60 * 24 * 90,
  });
}

const redirectUri = (p: string) => `${PUBLIC_URL}/auth/${p}/callback`;

export function mountAuth(app: Express) {
  app.get('/auth/me', (req, res) => {
    const user = userFromCookieHeader(req.headers.cookie);
    res.json({ user: user ?? null, providers: { google: !!providers.google, discord: !!providers.discord, guest: guestAllowed } });
  });

  app.post('/auth/logout', (_req, res) => {
    res.clearCookie(COOKIE);
    res.json({ ok: true });
  });

  app.post('/auth/guest', (req: Request, res) => {
    if (!guestAllowed) return res.status(403).json({ error: 'Connexion invité désactivée' });
    const name = String(req.body?.name ?? '').trim().slice(0, 24);
    if (name.length < 2) return res.status(400).json({ error: 'Pseudo trop court' });
    const user: User = { id: `guest:${crypto.randomUUID()}`, name, provider: 'guest', createdAt: Date.now() };
    saveUser(user);
    setSession(res, user);
    res.json({ user });
  });

  for (const name of ['google', 'discord'] as const) {
    app.get(`/auth/${name}`, (_req, res) => {
      const p = providers[name];
      if (!p) return res.status(404).send(`Connexion ${name} non configurée`);
      const state = crypto.randomBytes(16).toString('hex');
      res.cookie('oauth_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60 * 1000 });
      const url = new URL(p.authorize);
      url.search = new URLSearchParams({ client_id: p.id!, redirect_uri: redirectUri(name), response_type: 'code', scope: p.scope, state }).toString();
      res.redirect(url.toString());
    });

    app.get(`/auth/${name}/callback`, async (req, res) => {
      const p = providers[name];
      if (!p) return res.status(404).end();
      const state = parseCookie(req.headers.cookie ?? '').oauth_state;
      if (!state || state !== req.query.state) return res.status(400).send('État OAuth invalide, réessaie.');
      try {
        const tok = await fetch(p.token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: p.id!, client_secret: p.secret!, grant_type: 'authorization_code',
            code: String(req.query.code), redirect_uri: redirectUri(name),
          }),
        }).then((r) => r.json() as Promise<{ access_token?: string }>);
        if (!tok.access_token) throw new Error('jeton absent');
        const auth = { headers: { Authorization: `Bearer ${tok.access_token}` } };
        let user: User;
        if (name === 'google') {
          const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', auth).then((r) => r.json() as Promise<{ sub: string; name?: string; picture?: string }>);
          const id = `google:${info.sub}`;
          user = { ...(getUser(id) ?? { createdAt: Date.now() }), id, name: info.name ?? 'Joueur', avatar: info.picture, provider: 'google' };
        } else {
          const info = await fetch('https://discord.com/api/users/@me', auth).then((r) => r.json() as Promise<{ id: string; global_name?: string; username: string; avatar?: string }>);
          const id = `discord:${info.id}`;
          user = {
            ...(getUser(id) ?? { createdAt: Date.now() }), id, name: info.global_name ?? info.username, provider: 'discord',
            avatar: info.avatar ? `https://cdn.discordapp.com/avatars/${info.id}/${info.avatar}.png` : undefined,
          };
        }
        saveUser(user);
        setSession(res, user);
        res.clearCookie('oauth_state');
        res.redirect(PUBLIC_URL + '/');
      } catch (e) {
        console.error('OAuth', name, e);
        res.status(500).send('Échec de la connexion. Réessaie.');
      }
    });
  }
}
