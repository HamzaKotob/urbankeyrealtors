import { Hono } from 'hono';
import type { Env } from './lib/types';
import { publicRoutes } from './routes/public';
import { adminRoutes } from './routes/admin';
import { getSettings, getCountries } from './lib/db';
import { getMedia } from './lib/media';
import { getMe } from './lib/users';
import { accountRoutes } from './routes/account';
import { insightRoutes } from './routes/insights';
import { googleRoutes } from './routes/google';
import { Layout } from './views/layout';
import { NotFoundPage } from './views/public';

const app = new Hono<{ Bindings: Env }>();

// www.urbankeyrealtors.com (and http://) go to the main address, so links shared with or without www all work.
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  if (url.hostname.startsWith('www.') || (url.protocol === 'http:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')) {
    url.hostname = url.hostname.replace(/^www\./, '');
    url.protocol = 'https:';
    return c.redirect(url.toString(), 301);
  }
  await next();
  // Search engines: the workers.dev test address is never indexed, and every page names its address on the main domain.
  try {
    if (url.hostname.endsWith('.workers.dev')) c.res.headers.set('X-Robots-Tag', 'noindex');
    else if (c.env.SITE_URL && c.req.method === 'GET' && c.res.status === 200 && (c.res.headers.get('content-type') || '').includes('text/html') && !url.pathname.startsWith('/admin')) {
      c.res.headers.set('Link', `<${c.env.SITE_URL.replace(/\/$/, '')}${url.pathname}>; rel="canonical"`);
    }
  } catch { /* some cached responses have read-only headers */ }
});

// Uploaded photos stored in D1. Keys are unique, so browsers and Cloudflare's edge can cache them forever.
app.get('/media/*', async (c) => {
  const key = decodeURIComponent(c.req.path.slice('/media/'.length));
  const cache = caches.default;
  const hit = await cache.match(c.req.raw);
  if (hit) return hit;
  const file = await getMedia(c.env.DB, key);
  if (!file) return c.notFound();
  const res = new Response(file.body, {
    headers: { 'content-type': file.contentType, 'cache-control': 'public, max-age=31536000, immutable' },
  });
  c.executionCtx.waitUntil(cache.put(c.req.raw, res.clone()));
  return res;
});

app.route('/admin', adminRoutes);
app.route('/', googleRoutes);
app.route('/', accountRoutes);
app.route('/', insightRoutes);
app.route('/', publicRoutes);

app.notFound(async (c) => {
  if (c.req.path.startsWith('/admin')) return c.text('Not found', 404);
  const [s, countries, me] = await Promise.all([getSettings(c.env.DB), getCountries(c.env.DB), getMe(c)]);
  return c.html(
    <Layout s={s} me={me} title="Page not found" countries={countries}>
      <NotFoundPage />
    </Layout>,
    404,
  );
});

app.onError((err, c) => {
  console.error(err);
  return c.text('Something went wrong. Please try again.', 500);
});

export default app;
