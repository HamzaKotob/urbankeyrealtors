import { Hono, type Context, type Next } from 'hono';
import type { Env } from '../lib/types';
import { getCountries, getSettings } from '../lib/db';
import { endUserSession, getMe, getWishlist, hashPassword, safeNext, startUserSession, verifyPassword } from '../lib/users';
import { Layout } from '../views/layout';
import { googleEnabled } from './google';
import { AccountPage, DeleteAccountPage, ForgotPage, ForgotSentPage, LoginPage, ResetPage, SignupPage } from '../views/account';
import { mailEnabled, notifyAgency, sendMail } from '../lib/mail';
import { refLabel, waLink } from '../lib/format';

type C = Context<{ Bindings: Env }>;
export const accountRoutes = new Hono<{ Bindings: Env }>();

const clean = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const wantsJson = (c: C) => (c.req.header('accept') || '').includes('application/json');

// State-changing requests must come from this site.
async function sameOrigin(c: C, next: Next) {
  if (c.req.method === 'POST') {
    const origin = c.req.header('origin');
    if (origin && origin !== new URL(c.req.url).origin) return c.text('Bad origin', 403);
  }
  await next();
}
for (const path of ['/login', '/signup', '/logout', '/account/*', '/wishlist/*', '/forgot-password', '/reset-password']) accountRoutes.use(path, sameOrigin);

async function render(c: C, title: string, body: unknown, status: 200 | 400 | 401 | 409 = 200) {
  const [s, countries, me] = await Promise.all([getSettings(c.env.DB), getCountries(c.env.DB), getMe(c)]);
  return c.html(
    <Layout s={s} me={me} countries={countries} path={c.req.path} title={title} noindex>
      {body as any}
    </Layout>,
    status,
  );
}

/** Save a property picked before signing in (the heart was tapped while signed out). */
async function savePending(db: D1Database, userId: number, v: unknown) {
  const id = clean(v, 12);
  if (/^\d+$/.test(id)) await db.prepare('INSERT OR IGNORE INTO wishlist (user_id, property_id) SELECT ?, id FROM properties WHERE id = ? AND published = 1').bind(userId, Number(id)).run();
}

// ---------- Sign in ----------
const GOOGLE_ERRORS: Record<string, string> = {
  google: 'Google sign-in did not work. Please try again.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_email: 'Your Google account has no verified email address.',
  google_other: 'This email is already linked to a different Google account.',
};

accountRoutes.get('/login', async (c) => {
  const next = safeNext(c.req.query('next'));
  if (await getMe(c)) return c.redirect(next);
  return render(c, 'Sign in', <LoginPage next={next} save={clean(c.req.query('save'), 12)} google={googleEnabled(c.env)} mail={mailEnabled(c.env)} error={GOOGLE_ERRORS[c.req.query('error') || '']} />);
});

accountRoutes.post('/login', async (c) => {
  const b = await c.req.parseBody();
  const next = safeNext(b.next), save = clean(b.save, 12);
  const email = clean(b.email).toLowerCase();
  const password = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
  const user = email ? await c.env.DB.prepare('SELECT id, password_hash, google_sub FROM users WHERE email = ?').bind(email).first<{ id: number; password_hash: string; google_sub: string | null }>() : null;
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    const error = user && !user.password_hash && user.google_sub ? 'This account signs in with Google. Use the "Continue with Google" button.' : 'That email and password did not match.';
    return render(c, 'Sign in', <LoginPage next={next} save={save} email={email} google={googleEnabled(c.env)} mail={mailEnabled(c.env)} error={error} />, 401);
  }
  await c.env.DB.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").bind(user.id).run();
  await savePending(c.env.DB, user.id, save);
  await startUserSession(c, user.id);
  return c.redirect(next, 303);
});

// ---------- Create an account ----------
accountRoutes.get('/signup', async (c) => {
  const next = safeNext(c.req.query('next'));
  if (await getMe(c)) return c.redirect(next);
  return render(c, 'Create an account', <SignupPage next={next} save={clean(c.req.query('save'), 12)} google={googleEnabled(c.env)} />);
});

accountRoutes.post('/signup', async (c) => {
  const b = await c.req.parseBody();
  const next = safeNext(b.next), save = clean(b.save, 12);
  if (clean(b.website)) return c.redirect('/', 303); // bot
  const values = { name: clean(b.name, 120), email: clean(b.email).toLowerCase(), phone: clean(b.phone, 60) };
  const password = typeof b.password === 'string' ? b.password : '';
  const fail = (error: string, status: 400 | 409 = 400) => render(c, 'Create an account', <SignupPage next={next} save={save} values={values} error={error} google={googleEnabled(c.env)} />, status);
  if (!values.name) return fail('Please add your name.');
  if (!validEmail(values.email)) return fail('Please enter a valid email address.');
  if (password.length < 8) return fail('Please choose a password of at least 8 characters.');
  if (password.length > 200) return fail('That password is too long.');
  const exists = await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(values.email).first();
  if (exists) return fail('An account with this email already exists. Sign in instead.', 409);
  const row = await c.env.DB.prepare('INSERT INTO users (email, name, phone, password_hash, last_login_at) VALUES (?,?,?,?, datetime(\'now\')) RETURNING id')
    .bind(values.email, values.name, values.phone, await hashPassword(password)).first<{ id: number }>();
  if (!row) return fail('Something went wrong. Please try again.');
  await savePending(c.env.DB, row.id, save);
  await startUserSession(c, row.id);
  return c.redirect(next === '/account' ? '/account?welcome=1' : next, 303);
});

accountRoutes.post('/logout', (c) => {
  endUserSession(c);
  return c.redirect('/', 303);
});

// ---------- Wishlist ----------
accountRoutes.get('/account', async (c) => {
  const me = await getMe(c);
  if (!me) return c.redirect('/login?next=/account');
  const [s, countries, items, u] = await Promise.all([
    getSettings(c.env.DB), getCountries(c.env.DB), getWishlist(c.env.DB, me.id),
    c.env.DB.prepare('SELECT phone FROM users WHERE id = ?').bind(me.id).first<{ phone: string }>(),
  ]);
  const err = c.req.query('error') === 'pick' ? 'Tick at least one property to ask about.' : undefined;
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/account" title="Your wishlist" noindex>
      <AccountPage s={s} me={me} items={items} welcome={c.req.query('welcome') === '1'} phone={u?.phone || ''} sent={c.req.query('sent') === '1'} error={err} />
    </Layout>,
  );
});

// One enquiry about several saved properties, sent to the dashboard inbox and optionally opened in WhatsApp.
accountRoutes.post('/account/enquire', async (c) => {
  const me = await getMe(c);
  if (!me) return c.redirect('/login?next=/account', 303);
  const b = await c.req.parseBody({ all: true });
  const picks = ([] as unknown[]).concat(b.pick ?? []).map((v) => Number(v)).filter((n) => Number.isInteger(n) && me.saved.has(n)).slice(0, 50);
  if (picks.length === 0) return c.redirect('/account?error=pick#ask', 303);
  const db = c.env.DB;
  const marks = picks.map(() => '?').join(',');
  const [s, rows] = await Promise.all([
    getSettings(db),
    db.prepare(`SELECT id, slug, title, ref_code, price, purpose, rent_term FROM properties WHERE id IN (${marks}) AND published = 1`).bind(...picks).all<{ id: number; slug: string; title: string; ref_code: string; price: number; purpose: string; rent_term: string | null }>(),
  ]);
  const props = rows.results;
  if (props.length === 0) return c.redirect('/account?error=pick#ask', 303);
  const origin = new URL(c.req.url).origin;
  const topic = clean(b.topic, 80) || 'Ask about these properties';
  const note = clean(b.message, 2000);
  const phone = clean(b.phone, 60);
  const list = props.map((p) => `- ${p.title} (ref ${refLabel(p)}): ${origin}/property/${p.slug}`).join('\n');
  const message = `${topic}:\n${list}${note ? `\n\n${note}` : ''}`;
  const via = b.via === 'whatsapp' && s.whatsapp ? 'whatsapp' : 'email';
  await db.prepare('INSERT INTO inquiries (kind, name, email, phone, subject, message, property_id, meta) VALUES (?,?,?,?,?,?,?,?)').bind(
    'property', me.name || me.email, me.email, phone,
    `Wishlist: ${props.length} ${props.length === 1 ? 'property' : 'properties'}`,
    message, props.length === 1 ? props[0].id : null,
    JSON.stringify({ source: 'wishlist', sent_via: via, references: props.map((p) => refLabel(p)).join(', ') }),
  ).run();
  if (phone) await db.prepare("UPDATE users SET phone = ? WHERE id = ? AND phone = ''").bind(phone, me.id).run();
  const mail = notifyAgency(c.env, s, origin, {
    subject: `Wishlist enquiry from ${me.name || me.email}: ${props.length} ${props.length === 1 ? 'property' : 'properties'}`,
    intro: via === 'whatsapp' ? 'A member asked about saved properties (they also opened WhatsApp).' : 'A member asked an advisor about properties on their wishlist.',
    rows: [['Name', me.name || ''], ['Email', me.email], ['Phone', phone], ['Topic', topic], ['Properties', list], ['Message', note]],
    replyTo: me.email, replyName: me.name || me.email,
  });
  if (mail) c.executionCtx.waitUntil(mail);
  if (via === 'whatsapp') return c.redirect(waLink(s.whatsapp, `Hello, I am ${me.name || me.email}. ${message}`), 303);
  return c.redirect('/account?sent=1#ask', 303);
});

accountRoutes.post('/wishlist/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.parseBody();
  const referer = c.req.header('referer');
  const back = referer && new URL(referer).origin === new URL(c.req.url).origin ? new URL(referer).pathname + new URL(referer).search : '/account';
  const me = await getMe(c);
  if (!me) {
    const login = `/login?next=${encodeURIComponent(back)}&save=${id}`;
    return wantsJson(c) ? c.json({ login }, 401) : c.redirect(login, 303);
  }
  const db = c.env.DB;
  if (b.op === 'remove') {
    await db.prepare('DELETE FROM wishlist WHERE user_id = ? AND property_id = ?').bind(me.id, id).run();
    me.saved.delete(id);
  } else {
    const r = await db.prepare('INSERT OR IGNORE INTO wishlist (user_id, property_id) SELECT ?, id FROM properties WHERE id = ? AND published = 1').bind(me.id, id).run();
    if (r.meta.changes || me.saved.has(id)) me.saved.add(id);
    else if (wantsJson(c)) return c.json({ error: 'not_found' }, 404);
  }
  return wantsJson(c) ? c.json({ saved: me.saved.has(id), count: me.saved.size }) : c.redirect(back, 303);
});

// ---------- Delete account ----------
accountRoutes.get('/account/delete', async (c) => {
  const me = await getMe(c);
  if (!me) return c.redirect('/login?next=/account');
  return render(c, 'Delete your account', <DeleteAccountPage me={me} />);
});

accountRoutes.post('/account/delete', async (c) => {
  const me = await getMe(c);
  if (me) {
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM wishlist WHERE user_id = ?').bind(me.id),
      c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(me.id),
    ]);
  }
  endUserSession(c);
  return c.redirect('/', 303);
});

// ---------- Forgot password (reset link by email) ----------
const RESET_TTL = 60 * 60; // one hour

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

accountRoutes.get('/forgot-password', async (c) => {
  if (!mailEnabled(c.env)) return c.redirect('/login');
  return render(c, 'Reset your password', <ForgotPage email={clean(c.req.query('email'))} />);
});

accountRoutes.post('/forgot-password', async (c) => {
  if (!mailEnabled(c.env)) return c.redirect('/login', 303);
  const b = await c.req.parseBody();
  if (clean(b.website)) return c.redirect('/forgot-password?sent=1', 303); // bot
  const email = clean(b.email).toLowerCase();
  const db = c.env.DB;
  const now = Math.floor(Date.now() / 1000);
  const user = validEmail(email) ? await db.prepare('SELECT id, name FROM users WHERE email = ?').bind(email).first<{ id: number; name: string }>() : null;
  // At most one email every two minutes per account.
  const recent = user ? await db.prepare('SELECT 1 FROM password_resets WHERE user_id = ? AND created_at > ?').bind(user.id, now - 120).first() : null;
  if (user && !recent) {
    const raw = new Uint8Array(32);
    crypto.getRandomValues(raw);
    const token = btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await db.batch([
      db.prepare('DELETE FROM password_resets WHERE user_id = ? OR expires_at < ?').bind(user.id, now),
      db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?,?,?,?)').bind(await sha256(token), user.id, now + RESET_TTL, now),
    ]);
    const s = await getSettings(db);
    const site = s.site_name || 'Urban Key Realtors';
    const link = `${new URL(c.req.url).origin}/reset-password?token=${token}`;
    const hello = user.name ? `Hello ${user.name.split(' ')[0]},` : 'Hello,';
    await sendMail(c.env, {
      to: email,
      fromName: site,
      subject: `Reset your ${site} password`,
      text: `${hello}\n\nUse this link to choose a new password. It works once and expires in one hour:\n${link}\n\nIf you did not ask for this, you can ignore this email.\n\n${site}`,
      html: `<p>${esc(hello)}</p><p>Use the button below to choose a new password. The link works once and expires in one hour.</p><p><a href="${esc(link)}" style="display:inline-block;padding:12px 20px;background:#1c3a3a;color:#fff;border-radius:999px;text-decoration:none;font-weight:600">Choose a new password</a></p><p style="color:#5b6765;font-size:13px">If the button does not work, open this link: ${esc(link)}<br>If you did not ask for this, you can ignore this email.</p><p>${esc(site)}</p>`,
    });
  }
  // Same answer whether or not the email has an account.
  return c.redirect('/forgot-password/sent', 303);
});

accountRoutes.get('/forgot-password/sent', (c) => render(c, 'Check your email', <ForgotSentPage />));

async function validReset(db: D1Database, token: string) {
  if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) return null;
  return db.prepare('SELECT r.token_hash, r.user_id FROM password_resets r WHERE r.token_hash = ? AND r.expires_at > ?')
    .bind(await sha256(token), Math.floor(Date.now() / 1000)).first<{ token_hash: string; user_id: number }>();
}

accountRoutes.get('/reset-password', async (c) => {
  const token = c.req.query('token') || '';
  const ok = await validReset(c.env.DB, token);
  return render(c, 'Choose a new password', <ResetPage token={ok ? token : ''} />, ok ? 200 : 400);
});

accountRoutes.post('/reset-password', async (c) => {
  const b = await c.req.parseBody();
  const token = clean(b.token, 100);
  const password = typeof b.password === 'string' ? b.password : '';
  const r = await validReset(c.env.DB, token);
  if (!r) return render(c, 'Choose a new password', <ResetPage token="" />, 400);
  if (password.length < 8 || password.length > 200) return render(c, 'Choose a new password', <ResetPage token={token} error="Please choose a password of 8 to 200 characters." />, 400);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET password_hash = ?, last_login_at = datetime('now') WHERE id = ?").bind(await hashPassword(password), r.user_id),
    c.env.DB.prepare('DELETE FROM password_resets WHERE user_id = ?').bind(r.user_id),
  ]);
  await startUserSession(c, r.user_id);
  return c.redirect('/account', 303);
});
