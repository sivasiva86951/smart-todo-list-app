import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';
import { kvDel, kvGet, kvSet } from './_lib/store';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface StoredAuthUser {
  email: string;
  name: string;
  picture?: string;
  passwordHash?: string; // salt:hash
  provider: 'email' | 'google';
  createdAt: string;
}

interface StoredSession {
  token: string;
  email: string;
  name: string;
  picture?: string;
  provider: 'email' | 'google';
  expiresAt: number;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

async function createSession(user: StoredAuthUser): Promise<StoredSession> {
  const token = crypto.randomBytes(32).toString('hex');
  const session: StoredSession = {
    token,
    email: user.email,
    name: user.name,
    picture: user.picture,
    provider: user.provider,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  await kvSet(`remindly:session:${token}`, JSON.stringify(session));
  return session;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { action, email, password, name, token, googleAccessToken } =
    (req.body || {}) as {
      action?: 'register' | 'login' | 'google' | 'verify' | 'logout';
      email?: string;
      password?: string;
      name?: string;
      token?: string;
      googleAccessToken?: string;
    };

  try {
    if (action === 'register') {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !password || password.length < 6) {
        return res.status(400).json({
          error: 'Valid email and password (min 6 characters) are required.',
        });
      }
      const existing = await kvGet(`remindly:auth:${cleanEmail}`);
      if (existing) {
        return res.status(409).json({
          error: 'An account with this email already exists. Please sign in.',
        });
      }
      const user: StoredAuthUser = {
        email: cleanEmail,
        name: String(name || cleanEmail.split('@')[0]).trim(),
        passwordHash: hashPassword(password),
        provider: 'email',
        createdAt: new Date().toISOString(),
      };
      await kvSet(`remindly:auth:${cleanEmail}`, JSON.stringify(user));
      const session = await createSession(user);
      return res.status(200).json({ ok: true, session });
    }

    if (action === 'login') {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }
      const raw = await kvGet(`remindly:auth:${cleanEmail}`);
      if (!raw) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const user = JSON.parse(raw) as StoredAuthUser;
      if (!user.passwordHash || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const session = await createSession(user);
      return res.status(200).json({ ok: true, session });
    }

    if (action === 'google') {
      if (!googleAccessToken) {
        return res.status(400).json({ error: 'googleAccessToken is required.' });
      }
      const gRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${googleAccessToken}` },
      });
      if (!gRes.ok) {
        return res.status(401).json({ error: 'Google token verification failed.' });
      }
      const gUser = (await gRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };
      if (!gUser.email) {
        return res.status(400).json({ error: 'Google account has no email.' });
      }
      const cleanEmail = gUser.email.toLowerCase();
      const raw = await kvGet(`remindly:auth:${cleanEmail}`);
      let user: StoredAuthUser;
      if (raw) {
        user = JSON.parse(raw) as StoredAuthUser;
        if (gUser.picture && user.picture !== gUser.picture) {
          user.picture = gUser.picture;
          await kvSet(`remindly:auth:${cleanEmail}`, JSON.stringify(user));
        }
      } else {
        user = {
          email: cleanEmail,
          name: gUser.name || cleanEmail.split('@')[0],
          picture: gUser.picture,
          provider: 'google',
          createdAt: new Date().toISOString(),
        };
        await kvSet(`remindly:auth:${cleanEmail}`, JSON.stringify(user));
      }
      const session = await createSession(user);
      return res.status(200).json({ ok: true, session });
    }

    if (action === 'verify') {
      if (!token) return res.status(401).json({ error: 'Missing session token.' });
      const raw = await kvGet(`remindly:session:${token}`);
      if (!raw) return res.status(401).json({ error: 'Session not found.' });
      const session = JSON.parse(raw) as StoredSession;
      if (Date.now() >= session.expiresAt) {
        await kvDel(`remindly:session:${token}`);
        return res.status(401).json({ error: 'Session expired. Please sign in again.' });
      }
      return res.status(200).json({ ok: true, session });
    }

    if (action === 'logout') {
      if (token) await kvDel(`remindly:session:${token}`);
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Unknown auth action.' });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Authentication error',
    });
  }
}
