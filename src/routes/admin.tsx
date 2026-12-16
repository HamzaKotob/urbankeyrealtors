import { Hono, type Context } from 'hono';
import type { Env } from '../lib/types';
import { PROPERTY_TYPES } from '../lib/types';
import { checkCredentials, endSession, isLoggedIn, requireAdmin, startSession } from '../lib/auth';
import {
  getCities, getCountries, getFaqs, getImages, getInquiries, getPropertyById, getServices, getSettings, searchProperties, slugify, uniqueSlug,
} from '../lib/db';
import { AdminLayout, LoginPage } from '../views/admin/layout';
import { ContentPage, InquiriesPage, LocationsPage, Overview, PropertiesList, PropertyForm, SettingsPage } from '../views/admin/pages';

type C = Context<{ Bindings: Env }>;
export const adminRoutes = new Hono<{ Bindings: Env }>();

const str = (v: unknown, max = 5000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const intOrNull = (v: unknown) => {
  const s = str(v);
  return s !== '' && /^\d+$/.test(s) ? Number(s) : null;
};
const MAX_UPLOAD = 10 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' };

async function uploadImage(env: Env, file: File, prefix: string) {
  const ext = IMAGE_TYPES[file.type];
  if (!ext || file.size === 0 || file.size > MAX_UPLOAD) return null;
  const key = `${prefix}/${crypto.randomUUID()}.${ext}`;
  await env.MEDIA.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  return key;
}

function isR2Key(src: string) {
  return !!src && !/^https?:\/\//.test(src) && !src.startsWith('/');
}

async function page(c: C, title: string, body: unknown) {
  const [s, n] = await Promise.all([
    getSettings(c.env.DB),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM inquiries WHERE status = 'new'").first<{ n: number }>(),
  ]);
  const flash = new URL(c.req.url).searchParams.get('saved') ? 'Saved.' : undefined;
  return c.html(
    <AdminLayout title={title} path={c.req.path} siteName={s.site_name || 'Admin'} newCount={n?.n ?? 0} flash={flash}>
      {body as any}
    </AdminLayout>,
  );
}

// ---------- Auth ----------
adminRoutes.get('/login', async (c) => {
  if (await isLoggedIn(c)) return c.redirect('/admin');
  const s = await getSettings(c.env.DB);
  return c.html(<LoginPage siteName={s.site_name || 'Admin'} configured={!!(c.env.ADMIN_PASSWORD && c.env.SESSION_SECRET)} />);
});

adminRoutes.post('/login', async (c) => {
  const b = await c.req.parseBody();
  if (await checkCredentials(c.env, str(b.email), typeof b.password === 'string' ? b.password : '')) {
    await startSession(c);
    return c.redirect('/admin', 303);
  }
  await new Promise((r) => setTimeout(r, 600)); // slow down guessing
  const s = await getSettings(c.env.DB);
  return c.html(<LoginPage siteName={s.site_name || 'Admin'} error="That email and password did not match." configured={!!(c.env.ADMIN_PASSWORD && c.env.SESSION_SECRET)} />, 401);
});

adminRoutes.post('/logout', (c) => {
  endSession(c);
  return c.redirect('/admin/login', 303);
});

adminRoutes.use('*', async (c, next) => {
  if (c.req.path === '/admin/login') return next();
  return requireAdmin(c, next);
});

// ---------- Overview ----------
adminRoutes.get('/', async (c) => {
  const db = c.env.DB;
  const [s, stats, inquiries, recent] = await Promise.all([
    getSettings(db),
    db.prepare(`SELECT
        (SELECT COUNT(*) FROM properties WHERE published = 1) AS published,
        (SELECT COUNT(*) FROM properties WHERE published = 1 AND purpose = 'sale') AS sale,
        (SELECT COUNT(*) FROM properties WHERE published = 1 AND purpose = 'rent') AS rent,
        (SELECT COUNT(*) FROM inquiries WHERE status = 'new') AS newInq`).first<Record<string, number>>(),
    getInquiries(db).then((r) => r.slice(0, 6)),
    searchProperties(db, {}, { includeUnpublished: true, perPage: 6 }).then((r) => r.items),
  ]);
  return page(c, 'Overview', <Overview s={s} stats={stats ?? {}} inquiries={inquiries} recent={recent} />);
});

// ---------- Properties ----------
adminRoutes.get('/properties', async (c) => {
  const sp = new URL(c.req.url).searchParams;
  const q = sp.get('q') || '', purpose = sp.get('purpose') || '';
  const [s, countries, result] = await Promise.all([
    getSettings(c.env.DB),
    getCountries(c.env.DB),
    searchProperties(c.env.DB, { q, purpose }, { includeUnpublished: true, perPage: 500 }),
  ]);
  return page(c, 'Properties', <PropertiesList s={s} items={result.items} q={q} purpose={purpose} countries={countries} />);
});

adminRoutes.get('/properties/new', async (c) => {
  const [countries, cities] = await Promise.all([getCountries(c.env.DB), getCities(c.env.DB)]);
  return page(c, 'New property', <PropertyForm images={[]} countries={countries} cities={cities} />);
});

adminRoutes.get('/properties/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const [p, images, countries, cities] = await Promise.all([getPropertyById(c.env.DB, id), getImages(c.env.DB, id), getCountries(c.env.DB), getCities(c.env.DB)]);
  if (!p) return c.notFound();
  return page(c, p.title, <PropertyForm p={p} images={images} countries={countries} cities={cities} />);
});

function readPropertyBody(b: Record<string, unknown>) {
  const purpose = str(b.purpose) === 'rent' ? 'rent' : 'sale';
  const type = PROPERTY_TYPES.includes(str(b.type)) ? str(b.type) : 'Apartment';
  return {
    title: str(b.title, 140),
    purpose,
    status: purpose === 'sale' && str(b.status) === 'offplan' ? 'offplan' : 'ready',
    rent_term: purpose === 'rent' ? (str(b.rent_term) === 'yearly' ? 'yearly' : 'monthly') : null,
    category: str(b.category) === 'commercial' ? 'commercial' : 'residential',
    type,
    country_id: intOrNull(b.country_id),
    city_id: intOrNull(b.city_id),
    neighborhood: str(b.neighborhood, 120),
    price: intOrNull(b.price) ?? 0,
    bedrooms: intOrNull(b.bedrooms),
    bathrooms: intOrNull(b.bathrooms),
    size_m2: intOrNull(b.size_m2),
    description: str(b.description, 20000),
    features: str(b.features, 5000),
    featured: b.featured ? 1 : 0,
    published: b.published ? 1 : 0,
  };
}

async function saveImages(c: C, propertyId: number, b: Record<string, unknown>) {
  const db = c.env.DB;
  const existing = await getImages(db, propertyId);
  let nextSort = existing.reduce((m, i) => Math.max(m, i.sort), -1) + 1;

  // Removals
  const del = ([] as unknown[]).concat(b.delete_image ?? []).map((v) => Number(v)).filter(Boolean);
  for (const img of existing.filter((i) => del.includes(i.id))) {
    if (isR2Key(img.src)) await c.env.MEDIA.delete(img.src);
    await db.prepare('DELETE FROM property_images WHERE id = ? AND property_id = ?').bind(img.id, propertyId).run();
  }
  // Re-order
  for (const img of existing.filter((i) => !del.includes(i.id))) {
    const v = intOrNull(b[`sort_${img.id}`]);
    if (v != null && v !== img.sort) await db.prepare('UPDATE property_images SET sort = ? WHERE id = ?').bind(v, img.id).run();
  }
  // Uploads
  const files = ([] as unknown[]).concat(b.photos ?? []).filter((f): f is File => f instanceof File && f.size > 0);
  const added: string[] = [];
  for (const f of files.slice(0, 30)) {
    const key = await uploadImage(c.env, f, `properties/${propertyId}`);
    if (key) added.push(key);
  }
  for (const url of str(b.image_urls).split('\n').map((u) => u.trim()).filter((u) => /^https:\/\/\S+$/.test(u))) added.push(url);
  for (const src of added) {
    await db.prepare('INSERT INTO property_images (property_id, src, sort) VALUES (?,?,?)').bind(propertyId, src, nextSort++).run();
  }
  // Cover
  const remaining = await getImages(db, propertyId);
  const chosen = str(b.cover);
  const cover = remaining.find((i) => i.src === chosen)?.src ?? remaining[0]?.src ?? '';
  await db.prepare('UPDATE properties SET cover_image = ? WHERE id = ?').bind(cover, propertyId).run();
}

adminRoutes.post('/properties', async (c) => {
  const b = await c.req.parseBody({ all: true });
  const d = readPropertyBody(b);
  if (!d.title) return c.redirect('/admin/properties/new', 303);
  const slug = await uniqueSlug(c.env.DB, d.title);
  const row = await c.env.DB.prepare(
    `INSERT INTO properties (slug, title, purpose, status, rent_term, category, type, country_id, city_id, neighborhood, price, bedrooms, bathrooms, size_m2, description, features, featured, published)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
  ).bind(slug, d.title, d.purpose, d.status, d.rent_term, d.category, d.type, d.country_id, d.city_id, d.neighborhood, d.price, d.bedrooms, d.bathrooms, d.size_m2, d.description, d.features, d.featured, d.published).first<{ id: number }>();
  await saveImages(c, row!.id, b);
  return c.redirect(`/admin/properties/${row!.id}?saved=1`, 303);
});

adminRoutes.post('/properties/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const p = await getPropertyById(c.env.DB, id);
  if (!p) return c.notFound();
  const b = await c.req.parseBody({ all: true });
  const d = readPropertyBody(b);
  if (!d.title) d.title = p.title;
  const wanted = slugify(str(b.slug) || p.slug);
  const slug = wanted === p.slug ? p.slug : await uniqueSlug(c.env.DB, wanted, id);
  await c.env.DB.prepare(
    `UPDATE properties SET slug=?, title=?, purpose=?, status=?, rent_term=?, category=?, type=?, country_id=?, city_id=?, neighborhood=?, price=?, bedrooms=?, bathrooms=?, size_m2=?, description=?, features=?, featured=?, published=?, updated_at=datetime('now') WHERE id=?`,
  ).bind(slug, d.title, d.purpose, d.status, d.rent_term, d.category, d.type, d.country_id, d.city_id, d.neighborhood, d.price, d.bedrooms, d.bathrooms, d.size_m2, d.description, d.features, d.featured, d.published, id).run();
  await saveImages(c, id, b);
  return c.redirect(`/admin/properties/${id}?saved=1`, 303);
});

adminRoutes.post('/properties/:id{[0-9]+}/toggle', async (c) => {
  const id = Number(c.req.param('id'));
  const field = str((await c.req.parseBody()).field);
  if (field !== 'featured' && field !== 'published') return c.text('Bad field', 400);
  await c.env.DB.prepare(`UPDATE properties SET ${field} = 1 - ${field}, updated_at = datetime('now') WHERE id = ?`).bind(id).run();
  return c.redirect(c.req.header('referer') || '/admin/properties', 303);
});

adminRoutes.post('/properties/:id{[0-9]+}/delete', async (c) => {
  const id = Number(c.req.param('id'));
  const images = await getImages(c.env.DB, id);
  for (const i of images) if (isR2Key(i.src)) await c.env.MEDIA.delete(i.src);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM property_images WHERE property_id = ?').bind(id),
    c.env.DB.prepare('UPDATE inquiries SET property_id = NULL WHERE property_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM properties WHERE id = ?').bind(id),
  ]);
  return c.redirect('/admin/properties?saved=1', 303);
});

// ---------- Inquiries ----------
adminRoutes.get('/inquiries', async (c) => {
  const status = new URL(c.req.url).searchParams.get('status') || '';
  const [items, countRows] = await Promise.all([
    getInquiries(c.env.DB, status || undefined),
    c.env.DB.prepare('SELECT status, COUNT(*) AS n FROM inquiries GROUP BY status').all<{ status: string; n: number }>(),
  ]);
  const counts: Record<string, number> = { new: 0, read: 0, archived: 0 };
  for (const r of countRows.results) counts[r.status] = r.n;
  counts.inbox = counts.new + counts.read;
  counts.all = counts.inbox + counts.archived;
  return page(c, 'Enquiries', <InquiriesPage items={items} status={status} counts={counts} />);
});

adminRoutes.post('/inquiries/:id{[0-9]+}/status', async (c) => {
  const status = str((await c.req.parseBody()).status);
  if (!['new', 'read', 'archived'].includes(status)) return c.text('Bad status', 400);
  await c.env.DB.prepare('UPDATE inquiries SET status = ? WHERE id = ?').bind(status, Number(c.req.param('id'))).run();
  return c.redirect(c.req.header('referer') || '/admin/inquiries', 303);
});

// Opening an enquiry in the inbox marks it as read (called by admin.js).
adminRoutes.post('/inquiries/:id{[0-9]+}/seen', async (c) => {
  await c.env.DB.prepare("UPDATE inquiries SET status = 'read' WHERE id = ? AND status = 'new'").bind(Number(c.req.param('id'))).run();
  return c.body(null, 204);
});

adminRoutes.post('/inquiries/:id{[0-9]+}/delete', async (c) => {
  await c.env.DB.prepare('DELETE FROM inquiries WHERE id = ?').bind(Number(c.req.param('id'))).run();
  return c.redirect(c.req.header('referer') || '/admin/inquiries', 303);
});

// ---------- Locations ----------
adminRoutes.get('/locations', async (c) => {
  const [countries, cities, rows] = await Promise.all([
    getCountries(c.env.DB),
    getCities(c.env.DB),
    c.env.DB.prepare('SELECT country_id, COUNT(*) AS n FROM properties GROUP BY country_id').all<{ country_id: number; n: number }>(),
  ]);
  const counts = Object.fromEntries(rows.results.map((r) => [r.country_id, r.n]));
  return page(c, 'Locations', <LocationsPage countries={countries} cities={cities} counts={counts} />);
});

adminRoutes.post('/locations/country', async (c) => {
  const b = await c.req.parseBody();
  const name = str(b.name, 80);
  if (name) {
    let slug = slugify(name);
    const clash = await c.env.DB.prepare('SELECT id FROM countries WHERE slug = ?').bind(slug).first();
    if (clash) slug = `${slug}-${Date.now() % 1000}`;
    await c.env.DB.prepare('INSERT INTO countries (slug, name, blurb, sort) VALUES (?,?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM countries))').bind(slug, name, str(b.blurb, 300)).run();
  }
  return c.redirect('/admin/locations?saved=1', 303);
});

const RESERVED = new Set(['admin', 'properties', 'property', 'gallery', 'about', 'contact', 'list-your-property', 'media', 'css', 'js', 'img', 'sitemap-xml', 'robots-txt']);

adminRoutes.post('/locations/country/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const b = await c.req.parseBody();
  const current = await c.env.DB.prepare('SELECT * FROM countries WHERE id = ?').bind(id).first<{ slug: string; image: string }>();
  if (!current) return c.notFound();
  let slug = slugify(str(b.slug) || str(b.name));
  if (RESERVED.has(slug)) slug = `${slug}-property`;
  let image = str(b.image, 1000);
  if (b.photo instanceof File && b.photo.size > 0) {
    const key = await uploadImage(c.env, b.photo, 'countries');
    if (key) image = key;
  }
  if (isR2Key(current.image) && current.image !== image) await c.env.MEDIA.delete(current.image);
  await c.env.DB.prepare('UPDATE countries SET name = ?, slug = ?, blurb = ?, image = ?, sort = ? WHERE id = ?')
    .bind(str(b.name, 80) || 'Country', slug, str(b.blurb, 300), image, intOrNull(b.sort) ?? 0, id).run();
  return c.redirect('/admin/locations?saved=1', 303);
});

adminRoutes.post('/locations/country/:id{[0-9]+}/delete', async (c) => {
  const id = Number(c.req.param('id'));
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE properties SET country_id = NULL, city_id = NULL WHERE country_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM cities WHERE country_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM countries WHERE id = ?').bind(id),
  ]);
  return c.redirect('/admin/locations?saved=1', 303);
});

adminRoutes.post('/locations/city', async (c) => {
  const b = await c.req.parseBody();
  const name = str(b.name, 80), countryId = intOrNull(b.country_id);
  if (name && countryId) await c.env.DB.prepare('INSERT OR IGNORE INTO cities (country_id, name) VALUES (?,?)').bind(countryId, name).run();
  return c.redirect('/admin/locations?saved=1', 303);
});

adminRoutes.post('/locations/city/:id{[0-9]+}/delete', async (c) => {
  const id = Number(c.req.param('id'));
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE properties SET city_id = NULL WHERE city_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM cities WHERE id = ?').bind(id),
  ]);
  return c.redirect('/admin/locations?saved=1', 303);
});

// ---------- Content & settings ----------
adminRoutes.get('/content', async (c) => {
  const [s, services, faqs] = await Promise.all([getSettings(c.env.DB), getServices(c.env.DB), getFaqs(c.env.DB)]);
  return page(c, 'Website content', <ContentPage s={s} services={services} faqs={faqs} />);
});

adminRoutes.get('/settings', async (c) => {
  const s = await getSettings(c.env.DB);
  return page(c, 'Settings', <SettingsPage s={s} />);
});

const SETTING_KEYS = new Set([
  'site_name', 'tagline', 'hero_image', 'currency_symbol', 'phone_primary', 'phone_secondary', 'whatsapp', 'email', 'address', 'office_hours',
  'instagram', 'facebook', 'linkedin', 'hero_eyebrow', 'hero_title', 'hero_subtitle', 'cta_title', 'cta_body', 'about_title', 'about_body',
]);
const URL_KEYS = new Set(['instagram', 'facebook', 'linkedin']);

adminRoutes.post('/settings', async (c) => {
  const b = await c.req.parseBody();
  const stmts = [];
  for (const [k, v] of Object.entries(b)) {
    if (!SETTING_KEYS.has(k) || typeof v !== 'string') continue;
    let val = v.trim().slice(0, 10000);
    if (URL_KEYS.has(k) && val && !/^https?:\/\//.test(val)) val = `https://${val}`;
    stmts.push(c.env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, val));
  }
  if (b.hero_photo instanceof File && b.hero_photo.size > 0) {
    const key = await uploadImage(c.env, b.hero_photo, 'site');
    if (key) stmts.push(c.env.DB.prepare("INSERT INTO settings (key, value) VALUES ('hero_image', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key));
  }
  if (stmts.length) await c.env.DB.batch(stmts);
  const back = str(b._back);
  return c.redirect(`${back === '/admin/content' ? back : '/admin/settings'}?saved=1`, 303);
});

for (const [path, table, cols] of [
  ['services', 'services', ['title', 'body']],
  ['faqs', 'faqs', ['question', 'answer']],
] as const) {
  adminRoutes.post(`/${path}`, async (c) => {
    const b = await c.req.parseBody();
    const [a, z] = cols.map((k) => str(b[k]));
    if (a && z) await c.env.DB.prepare(`INSERT INTO ${table} (${cols[0]}, ${cols[1]}, sort) VALUES (?, ?, (SELECT COALESCE(MAX(sort),0)+1 FROM ${table}))`).bind(a, z).run();
    return c.redirect('/admin/content?saved=1', 303);
  });
  adminRoutes.post(`/${path}/:id{[0-9]+}`, async (c) => {
    const b = await c.req.parseBody();
    const [a, z] = cols.map((k) => str(b[k]));
    if (a) await c.env.DB.prepare(`UPDATE ${table} SET ${cols[0]} = ?, ${cols[1]} = ?, sort = ? WHERE id = ?`).bind(a, z, intOrNull(b.sort) ?? 0, Number(c.req.param('id'))).run();
    return c.redirect('/admin/content?saved=1', 303);
  });
  adminRoutes.post(`/${path}/:id{[0-9]+}/delete`, async (c) => {
    await c.env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(Number(c.req.param('id'))).run();
    return c.redirect('/admin/content?saved=1', 303);
  });
}
