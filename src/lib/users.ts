import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env, Property } from './types';
import { hmac, safeEqual } from './auth';

// Visitor accounts (separate from the single dashboard login).

const COOKIE = 'uk_user';
const MAX_AGE = 60 * 60 * 24 * 30;
// 100,000 is the most PBKDF2 iterations Cloudflare Workers allow.
const ITERATIONS = 100_000;

export type Me = { id: number; name: string; email: string; saved: Set<number> };
type C = Context<{ Bindings: Env }>;

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(await derive(password, salt, ITERATIONS))}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, iter, salt, hash] = stored.split('$');
  if (alg !== 'pbkdf2' || !iter || !salt || !hash) return false;
  return safeEqual(b64(await derive(password, unb64(salt), Number(iter))), hash);
}

export async function startUserSession(c: C, userId: number) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const payload = `${userId}.${exp}`;
  // The "user:" prefix keeps these signatures from ever matching a dashboard cookie.
  const sig = await hmac(c.env.SESSION_SECRET, `user:${payload}`);
  setCookie(c, COOKIE, `${payload}.${sig}`, {
    path: '/',
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    maxAge: MAX_AGE,
  });
}

export function endUserSession(c: C) {
  deleteCookie(c, COOKIE, { path: '/' });
}

async function sessionUserId(c: C) {
  const v = getCookie(c, COOKIE);
  if (!v || !c.env.SESSION_SECRET) return null;
  const [id, exp, sig] = v.split('.');
  if (!id || !exp || !sig || !/^\d+$/.test(id) || Number(exp) < Date.now() / 1000) return null;
  return safeEqual(sig, await hmac(c.env.SESSION_SECRET, `user:${id}.${exp}`)) ? Number(id) : null;
}

/** The signed-in visitor and the ids of the properties they saved, or null. */
export async function getMe(c: C): Promise<Me | null> {
  const id = await sessionUserId(c);
  if (id == null) return null;
  const db = c.env.DB;
  const [user, saved] = await db.batch([
    db.prepare('SELECT id, name, email FROM users WHERE id = ?').bind(id),
    db.prepare('SELECT property_id FROM wishlist WHERE user_id = ?').bind(id),
  ]);
  const u = (user.results as { id: number; name: string; email: string }[])[0];
  if (!u) return null;
  return { ...u, saved: new Set((saved.results as { property_id: number }[]).map((r) => r.property_id)) };
}

export async function getWishlist(db: D1Database, userId: number) {
  const r = await db.prepare(
    `SELECT p.*, c.name AS country_name, c.slug AS country_slug, ci.name AS city_name
     FROM wishlist w JOIN properties p ON p.id = w.property_id
     LEFT JOIN countries c ON c.id = p.country_id LEFT JOIN cities ci ON ci.id = p.city_id
     WHERE w.user_id = ? AND p.published = 1 ORDER BY w.created_at DESC`,
  ).bind(userId).all<Property>();
  return r.results;
}

/** Only allow redirects back to a path on this site. */
export function safeNext(v: unknown, fallback = '/account') {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') ? s.slice(0, 500) : fallback;
}
