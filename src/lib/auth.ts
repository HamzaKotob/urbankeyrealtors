import type { Context, Next } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env } from './types';

const COOKIE = 'uk_admin';
const MAX_AGE = 60 * 60 * 24 * 7;

export async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function checkCredentials(env: Env, email: string, password: string) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return false;
  // Compare HMACs so timing does not leak password length.
  const [a, b] = await Promise.all([hmac(env.SESSION_SECRET, password), hmac(env.SESSION_SECRET, env.ADMIN_PASSWORD)]);
  return email.trim().toLowerCase() === (env.ADMIN_EMAIL || '').trim().toLowerCase() && safeEqual(a, b);
}

export async function startSession(c: Context<{ Bindings: Env }>) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const payload = `admin.${exp}`;
  const sig = await hmac(c.env.SESSION_SECRET, payload);
  setCookie(c, COOKIE, `${payload}.${sig}`, {
    path: '/',
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    maxAge: MAX_AGE,
  });
}

export function endSession(c: Context) {
  deleteCookie(c, COOKIE, { path: '/' });
}

export async function isLoggedIn(c: Context<{ Bindings: Env }>) {
  const v = getCookie(c, COOKIE);
  if (!v || !c.env.SESSION_SECRET) return false;
  const parts = v.split('.');
  if (parts.length !== 3) return false;
  const [who, exp, sig] = parts;
  if (who !== 'admin' || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, await hmac(c.env.SESSION_SECRET, `${who}.${exp}`));
}

export async function requireAdmin(c: Context<{ Bindings: Env }>, next: Next) {
  if (!(await isLoggedIn(c))) return c.redirect('/admin/login');
  // Basic CSRF defence: state-changing requests must come from our own origin.
  if (c.req.method !== 'GET') {
    const origin = c.req.header('origin');
    if (origin && origin !== new URL(c.req.url).origin) return c.text('Bad origin', 403);
  }
  await next();
}
