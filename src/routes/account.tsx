import { Hono, type Context, type Next } from 'hono';
import type { Env } from '../lib/types';
import { getCountries, getSettings } from '../lib/db';
import { endUserSession, getMe, getWishlist, hashPassword, safeNext, startUserSession, verifyPassword } from '../lib/users';
import { Layout } from '../views/layout';
import { AccountPage, DeleteAccountPage, LoginPage, SignupPage } from '../views/account';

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
for (const path of ['/login', '/signup', '/logout', '/account/*', '/wishlist/*']) accountRoutes.use(path, sameOrigin);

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
accountRoutes.get('/login', async (c) => {
  const next = safeNext(c.req.query('next'));
  if (await getMe(c)) return c.redirect(next);
  return render(c, 'Sign in', <LoginPage next={next} save={clean(c.req.query('save'), 12)} />);
});

accountRoutes.post('/login', async (c) => {
  const b = await c.req.parseBody();
  const next = safeNext(b.next), save = clean(b.save, 12);
  const email = clean(b.email).toLowerCase();
  const password = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
  const user = email ? await c.env.DB.prepare('SELECT id, password_hash FROM users WHERE email = ?').bind(email).first<{ id: number; password_hash: string }>() : null;
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return render(c, 'Sign in', <LoginPage next={next} save={save} email={email} error="That email and password did not match." />, 401);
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
  return render(c, 'Create an account', <SignupPage next={next} save={clean(c.req.query('save'), 12)} />);
});

accountRoutes.post('/signup', async (c) => {
  const b = await c.req.parseBody();
  const next = safeNext(b.next), save = clean(b.save, 12);
  if (clean(b.website)) return c.redirect('/', 303); // bot
  const values = { name: clean(b.name, 120), email: clean(b.email).toLowerCase(), phone: clean(b.phone, 60) };
  const password = typeof b.password === 'string' ? b.password : '';
  const fail = (error: string, status: 400 | 409 = 400) => render(c, 'Create an account', <SignupPage next={next} save={save} values={values} error={error} />, status);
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
  const [s, countries, items] = await Promise.all([getSettings(c.env.DB), getCountries(c.env.DB), getWishlist(c.env.DB, me.id)]);
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/account" title="Your wishlist" noindex>
      <AccountPage s={s} me={me} items={items} welcome={c.req.query('welcome') === '1'} />
    </Layout>,
  );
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
