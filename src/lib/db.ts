import type { City, Country, Faq, Inquiry, Property, Service, Settings } from './types';

export async function getSettings(db: D1Database): Promise<Settings> {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
  const s: Settings = {};
  for (const r of results) s[r.key] = r.value;
  return s;
}

export async function getCountries(db: D1Database) {
  return (await db.prepare('SELECT * FROM countries ORDER BY sort, name').all<Country>()).results;
}

export async function getCities(db: D1Database) {
  return (await db.prepare('SELECT * FROM cities ORDER BY name').all<City>()).results;
}

export async function getFaqs(db: D1Database) {
  return (await db.prepare('SELECT * FROM faqs ORDER BY sort, id').all<Faq>()).results;
}

export async function getServices(db: D1Database) {
  return (await db.prepare('SELECT * FROM services ORDER BY sort, id').all<Service>()).results;
}

const PROPERTY_SELECT = `SELECT p.*, c.name AS country_name, c.slug AS country_slug, ci.name AS city_name
  FROM properties p
  LEFT JOIN countries c ON c.id = p.country_id
  LEFT JOIN cities ci ON ci.id = p.city_id`;

export type PropertyFilters = {
  purpose?: string;
  status?: string;
  rent_term?: string;
  term?: string; // combined: ready | offplan | monthly | yearly
  category?: string;
  type?: string;
  country?: string; // slug
  city?: string; // id
  min?: string;
  max?: string;
  beds?: string;
  q?: string;
  sort?: string;
  page?: string;
};

export async function searchProperties(db: D1Database, f: PropertyFilters, opts: { includeUnpublished?: boolean; perPage?: number } = {}) {
  const where: string[] = [];
  const args: unknown[] = [];
  if (!opts.includeUnpublished) where.push('p.published = 1');
  if (f.purpose === 'sale' || f.purpose === 'rent') { where.push('p.purpose = ?'); args.push(f.purpose); }
  if (f.term === 'ready' || f.term === 'offplan') { f = { ...f, status: f.term }; }
  if (f.term === 'monthly' || f.term === 'yearly') { f = { ...f, rent_term: f.term }; }
  if (f.status === 'ready' || f.status === 'offplan') { where.push('p.status = ?'); args.push(f.status); }
  if (f.rent_term === 'monthly' || f.rent_term === 'yearly') { where.push("p.purpose = 'rent' AND p.rent_term = ?"); args.push(f.rent_term); }
  if (f.category === 'residential' || f.category === 'commercial') { where.push('p.category = ?'); args.push(f.category); }
  if (f.type) { where.push('p.type = ?'); args.push(f.type); }
  if (f.country) { where.push('c.slug = ?'); args.push(f.country); }
  if (f.city && /^\d+$/.test(f.city)) { where.push('p.city_id = ?'); args.push(Number(f.city)); }
  if (f.min && /^\d+$/.test(f.min)) { where.push('p.price >= ?'); args.push(Number(f.min)); }
  if (f.max && /^\d+$/.test(f.max)) { where.push('p.price <= ?'); args.push(Number(f.max)); }
  if (f.beds && /^\d+$/.test(f.beds)) { where.push('p.bedrooms >= ?'); args.push(Number(f.beds)); }
  if (f.q) {
    where.push('(p.title LIKE ? OR p.neighborhood LIKE ? OR ci.name LIKE ? OR p.slug LIKE ? OR p.ref_code LIKE ?)');
    const like = `%${f.q}%`;
    args.push(like, like, like, like, like);
  }
  const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const order =
    f.sort === 'price_asc' ? 'p.price ASC' :
    f.sort === 'price_desc' ? 'p.price DESC' :
    opts.includeUnpublished ? 'p.updated_at DESC' : 'p.featured DESC, p.created_at DESC';
  const perPage = opts.perPage ?? 12;
  const page = Math.max(1, Number(f.page) || 1);

  const countRow = await db
    .prepare(`SELECT COUNT(*) AS n FROM properties p LEFT JOIN countries c ON c.id = p.country_id LEFT JOIN cities ci ON ci.id = p.city_id${whereSql}`)
    .bind(...args)
    .first<{ n: number }>();
  const { results } = await db
    .prepare(`${PROPERTY_SELECT}${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .bind(...args, perPage, (page - 1) * perPage)
    .all<Property>();
  const total = countRow?.n ?? 0;
  return { items: results, total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
}

export async function getFeatured(db: D1Database, limit = 6) {
  return (await db.prepare(`${PROPERTY_SELECT} WHERE p.published = 1 ORDER BY p.featured DESC, p.created_at DESC LIMIT ?`).bind(limit).all<Property>()).results;
}

export async function getPropertyBySlug(db: D1Database, slug: string) {
  return db.prepare(`${PROPERTY_SELECT} WHERE p.slug = ?`).bind(slug).first<Property>();
}

export async function getPropertyById(db: D1Database, id: number) {
  return db.prepare(`${PROPERTY_SELECT} WHERE p.id = ?`).bind(id).first<Property>();
}

export async function getImages(db: D1Database, propertyId: number) {
  return (await db.prepare('SELECT id, src, sort FROM property_images WHERE property_id = ? ORDER BY sort, id').bind(propertyId).all<{ id: number; src: string; sort: number }>()).results;
}

export async function getRelated(db: D1Database, p: Property, limit = 3) {
  return (await db
    .prepare(`${PROPERTY_SELECT} WHERE p.published = 1 AND p.id != ? AND (p.country_id = ? OR p.type = ?) ORDER BY (p.country_id = ?) DESC, p.featured DESC LIMIT ?`)
    .bind(p.id, p.country_id, p.type, p.country_id, limit)
    .all<Property>()).results;
}

export async function getInquiries(db: D1Database, status?: string) {
  const where = status && status !== 'all' ? 'WHERE i.status = ?' : "WHERE i.status != 'archived'";
  const stmt = db.prepare(`SELECT i.*, p.title AS property_title, p.slug AS property_slug FROM inquiries i LEFT JOIN properties p ON p.id = i.property_id ${status === 'all' ? '' : where} ORDER BY i.created_at DESC, i.id DESC LIMIT 200`);
  return (await (status && status !== 'all' ? stmt.bind(status) : stmt).all<Inquiry>()).results;
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'property';
}

export async function uniqueSlug(db: D1Database, base: string, excludeId?: number) {
  let slug = slugify(base);
  let n = 1;
  while (true) {
    const row = await db.prepare('SELECT id FROM properties WHERE slug = ?').bind(slug).first<{ id: number }>();
    if (!row || row.id === excludeId) return slug;
    n++;
    slug = `${slugify(base)}-${n}`;
  }
}
