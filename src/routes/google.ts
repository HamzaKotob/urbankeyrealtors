import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env } from '../lib/types';
import { hmac, safeEqual } from '../lib/auth';
import { safeNext, startUserSession } from '../lib/users';

// "Sign in with Google" (OpenID Connect, authorization code flow).
// Needs the GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET secrets; the button stays hidden until both are set.

type C = Context<{ Bindings: Env }>;
export const googleRoutes = new Hono<{ Bindings: Env }>();

const STATE_COOKIE = 'uk_g_state';
export const googleEnabled = (env: Env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.SESSION_SECRET);
const callbackUrl = (c: C) => `${new URL(c.req.url).origin}/auth/google/callback`;

const b64url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));

googleRoutes.get('/auth/google', async (c) => {
  if (!googleEnabled(c.env)) return c.redirect('/login');
  const nonce = b64url(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
  const save = (c.req.query('save') || '').replace(/\D/g, '').slice(0, 12);
  const data = b64url(JSON.stringify({ n: nonce, next: safeNext(c.req.query('next')), save }));
  const state = `${data}.${await hmac(c.env.SESSION_SECRET, `google:${data}`)}`;
  // The nonce cookie ties the callback to this browser (stops login CSRF).
  setCookie(c, STATE_COOKIE, nonce, { path: '/auth/google', httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax', maxAge: 600 });
  const q = new URLSearchParams({
    client_id: c.env.GOOGLE_CLIENT_ID!,
    redirect_uri: callbackUrl(c),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
});

googleRoutes.get('/auth/google/callback', async (c) => {
  const fail = (why: string) => c.redirect(`/login?error=${why}`);
  if (!googleEnabled(c.env)) return fail('google');
  const { code, state = '', error } = c.req.query();
  if (error) return fail('google_cancelled');
  const [data, sig] = state.split('.');
  const cookieNonce = getCookie(c, STATE_COOKIE);
  deleteCookie(c, STATE_COOKIE, { path: '/auth/google' });
  if (!code || !data || !sig || !cookieNonce || !safeEqual(sig, await hmac(c.env.SESSION_SECRET, `google:${data}`))) return fail('google');
  let st: { n: string; next: string; save: string };
  try { st = JSON.parse(unb64url(data)); } catch { return fail('google'); }
  if (!safeEqual(st.n, cookieNonce)) return fail('google');

  // Swap the code for tokens. The ID token comes straight from Google over TLS, so its claims can be read directly.
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: c.env.GOOGLE_CLIENT_ID!, client_secret: c.env.GOOGLE_CLIENT_SECRET!, redirect_uri: callbackUrl(c), grant_type: 'authorization_code' }),
  });
  if (!res.ok) {
    console.error('Google token exchange failed', res.status, await res.text());
    return fail('google');
  }
  const { id_token } = await res.json<{ id_token?: string }>();
  let claims: { iss?: string; aud?: string; sub?: string; email?: string; email_verified?: boolean; name?: string; exp?: number };
  try { claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(unb64url(id_token!.split('.')[1]), (ch) => ch.charCodeAt(0)))); } catch { return fail('google'); }
  const okIssuer = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  if (!okIssuer || claims.aud !== c.env.GOOGLE_CLIENT_ID || !claims.sub || (claims.exp ?? 0) < Date.now() / 1000) return fail('google');
  if (!claims.email || !claims.email_verified) return fail('google_email');

  const db = c.env.DB;
  const email = claims.email.toLowerCase();
  // Same Google account, or an existing member with the same (Google-verified) email: link and sign in.
  let user = await db.prepare('SELECT id, google_sub FROM users WHERE google_sub = ? OR email = ? ORDER BY google_sub = ? DESC LIMIT 1')
    .bind(claims.sub, email, claims.sub).first<{ id: number; google_sub: string | null }>();
  if (user && user.google_sub && user.google_sub !== claims.sub) return fail('google_other');
  if (user) {
    await db.prepare("UPDATE users SET google_sub = ?, last_login_at = datetime('now') WHERE id = ?").bind(claims.sub, user.id).run();
  } else {
    user = await db.prepare("INSERT INTO users (email, name, password_hash, google_sub, last_login_at) VALUES (?, ?, '', ?, datetime('now')) RETURNING id, google_sub")
      .bind(email, (claims.name || '').slice(0, 120), claims.sub).first<{ id: number; google_sub: string }>();
    if (!user) return fail('google');
  }
  if (st.save) await db.prepare('INSERT OR IGNORE INTO wishlist (user_id, property_id) SELECT ?, id FROM properties WHERE id = ? AND published = 1').bind(user.id, Number(st.save)).run();
  await startUserSession(c, user.id);
  return c.redirect(safeNext(st.next));
});
