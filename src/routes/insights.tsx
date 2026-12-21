import { Hono, type Context } from 'hono';
import type { Env, Insight } from '../lib/types';
import { getCountries, getSettings, slugify } from '../lib/db';
import { getMe } from '../lib/users';
import { imageUrl } from '../lib/format';
import { deleteMedia, isStoredKey, putMedia } from '../lib/media';
import { Layout } from '../views/layout';
import { InsightPage, InsightsPage } from '../views/insights';
import { InsightForm, InsightsAdminList } from '../views/admin/insights';

type C = Context<{ Bindings: Env }>;
type PageFn = (c: C, title: string, body: unknown) => Promise<Response>;
const str = (v: unknown, max = 20000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function getLatestInsights(db: D1Database, limit = 3) {
  return (await db.prepare('SELECT * FROM insights WHERE published = 1 ORDER BY published_at DESC, id DESC LIMIT ?').bind(limit).all<Insight>()).results;
}

// ---------- Public pages ----------
export const insightRoutes = new Hono<{ Bindings: Env }>();

// Old address of the blog.
insightRoutes.get('/market-insights', (c) => c.redirect(`/blog${new URL(c.req.url).search}`, 301));
insightRoutes.get('/market-insights/:slug', (c) => c.redirect(`/blog/${encodeURIComponent(c.req.param('slug'))}`, 301));

insightRoutes.get('/blog', async (c) => {
  const db = c.env.DB;
  const topic = str(c.req.query('topic'), 80);
  const [s, countries, me, all] = await Promise.all([
    getSettings(db), getCountries(db), getMe(c),
    db.prepare('SELECT * FROM insights WHERE published = 1 ORDER BY published_at DESC, id DESC LIMIT 200').all<Insight>(),
  ]);
  const categories = [...new Set(all.results.map((i) => i.category).filter(Boolean))];
  const items = topic ? all.results.filter((i) => i.category === topic) : all.results;
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/blog" title="Blog" description="Market news, buying guides and area guides for Lebanon, Cyprus and the UAE.">
      <InsightsPage items={items} categories={categories} category={topic} />
    </Layout>,
  );
});

insightRoutes.get('/blog/:slug', async (c) => {
  const db = c.env.DB;
  const i = await db.prepare('SELECT * FROM insights WHERE slug = ? AND published = 1').bind(c.req.param('slug')).first<Insight>();
  if (!i) return c.notFound();
  const [s, countries, me, more] = await Promise.all([
    getSettings(db), getCountries(db), getMe(c),
    db.prepare('SELECT * FROM insights WHERE published = 1 AND id != ? ORDER BY published_at DESC, id DESC LIMIT 3').bind(i.id).all<Insight>(),
  ]);
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/blog" title={i.title} description={i.excerpt || undefined} image={i.image ? imageUrl(i.image) : undefined}>
      <InsightPage i={i} more={more.results} />
    </Layout>,
  );
});

// ---------- Dashboard ----------
async function uniqueSlug(db: D1Database, base: string, id?: number) {
  const root = slugify(base) || 'article';
  for (let n = 1; ; n++) {
    const slug = n === 1 ? root : `${root}-${n}`;
    const hit = await db.prepare('SELECT id FROM insights WHERE slug = ?').bind(slug).first<{ id: number }>();
    if (!hit || hit.id === id) return slug;
  }
}

async function save(c: C, current?: Insight) {
  const db = c.env.DB;
  const b = await c.req.parseBody();
  const title = str(b.title, 200);
  if (!title) return c.redirect(current ? `/admin/insights/${current.id}` : '/admin/insights/new', 303);
  const slug = await uniqueSlug(db, str(b.slug, 120) || title, current?.id);
  let image = current?.image ?? '';
  if (b.remove_image === '1') image = '';
  if (b.photo instanceof File && b.photo.size > 0) {
    const key = await putMedia(db, b.photo, 'insights');
    if (key) image = key;
  }
  if (current && isStoredKey(current.image) && current.image !== image) await deleteMedia(db, current.image);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(str(b.published_at)) ? str(b.published_at) : new Date().toISOString().slice(0, 10);
  const vals = [slug, title, str(b.category, 80), str(b.country, 80), str(b.excerpt, 400), str(b.body, 50000), image, b.published === '1' ? 1 : 0, date];
  if (current) {
    await db.prepare("UPDATE insights SET slug=?, title=?, category=?, country=?, excerpt=?, body=?, image=?, published=?, published_at=?, updated_at=datetime('now') WHERE id=?").bind(...vals, current.id).run();
  } else {
    await db.prepare('INSERT INTO insights (slug, title, category, country, excerpt, body, image, published, published_at) VALUES (?,?,?,?,?,?,?,?,?)').bind(...vals).run();
  }
  return c.redirect('/admin/insights?saved=1', 303);
}

export function registerInsightsAdmin(app: Hono<{ Bindings: Env }>, page: PageFn) {
  app.get('/insights', async (c) => {
    const items = (await c.env.DB.prepare('SELECT * FROM insights ORDER BY published_at DESC, id DESC').all<Insight>()).results;
    return page(c, 'Blog', <InsightsAdminList items={items} />);
  });
  app.get('/insights/new', async (c) => page(c, 'Add article', <InsightForm countries={await getCountries(c.env.DB)} />));
  app.post('/insights/new', (c) => save(c));
  app.get('/insights/:id{[0-9]+}', async (c) => {
    const i = await c.env.DB.prepare('SELECT * FROM insights WHERE id = ?').bind(Number(c.req.param('id'))).first<Insight>();
    if (!i) return c.redirect('/admin/insights', 303);
    return page(c, 'Edit article', <InsightForm i={i} countries={await getCountries(c.env.DB)} />);
  });
  app.post('/insights/:id{[0-9]+}', async (c) => {
    const i = await c.env.DB.prepare('SELECT * FROM insights WHERE id = ?').bind(Number(c.req.param('id'))).first<Insight>();
    if (!i) return c.redirect('/admin/insights', 303);
    return save(c, i);
  });
  app.post('/insights/:id{[0-9]+}/delete', async (c) => {
    const i = await c.env.DB.prepare('SELECT * FROM insights WHERE id = ?').bind(Number(c.req.param('id'))).first<Insight>();
    if (i) {
      if (isStoredKey(i.image)) await deleteMedia(c.env.DB, i.image);
      await c.env.DB.prepare('DELETE FROM insights WHERE id = ?').bind(i.id).run();
    }
    return c.redirect('/admin/insights', 303);
  });
}
