import type { Context, Hono } from 'hono';
import type { City, Country, Env, Property } from '../lib/types';
import { PROPERTY_TYPES } from '../lib/types';
import { parseCsv, toCsv } from '../lib/csv';
import { slugify } from '../lib/db';
import { refLabel } from '../lib/format';
import { deleteMedia, isStoredKey, putMedia } from '../lib/media';

type C = Context<{ Bindings: Env }>;
type PageFn = (c: C, title: string, body: unknown) => Promise<Response>;

export const COLUMNS = [
  'ref', 'id', 'slug', 'title', 'purpose', 'status', 'rent_term', 'category', 'type', 'country', 'city', 'neighborhood',
  'price', 'bedrooms', 'bathrooms', 'size_m2', 'featured', 'published', 'features', 'photos', 'description',
] as const;
type Row = Partial<Record<(typeof COLUMNS)[number], string>> & { __line?: string };

const LIST_SEP = ' | ';
const yes = (v: string | undefined, dflt: boolean) => {
  const s = (v ?? '').trim().toLowerCase();
  if (!s) return dflt;
  return ['1', 'yes', 'y', 'true', 'x', 'نعم'].includes(s);
};
const intOrNull = (v: string | undefined) => {
  const s = (v ?? '').replace(/[,\s$€£]/g, '');
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s)) : null;
};
const splitList = (v: string | undefined) => (v ?? '').split(/\s*\|\s*|\r?\n/).map((x) => x.trim()).filter(Boolean);

function photoForExport(src: string, origin: string) {
  if (!src) return '';
  if (/^https?:\/\//.test(src)) return src;
  if (src.startsWith('/')) return origin + src;
  return `${origin}/media/${src}`;
}

function photoFromImport(url: string, origin: string) {
  if (url.startsWith(`${origin}/media/`)) return decodeURIComponent(url.slice(origin.length + 7));
  if (url.startsWith('/media/')) return decodeURIComponent(url.slice(7));
  if (url.startsWith(`${origin}/img/`)) return url.slice(origin.length);
  return /^https:\/\/\S+$/.test(url) ? url : null;
}

function download(body: string, filename: string) {
  return new Response(body, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${filename}"`, 'cache-control': 'no-store' },
  });
}

// ---------- Views ----------
function ImportPage({ result }: { result?: ImportResult }) {
  return (
    <>
      <header class="page-head">
        <div><a href="/admin/properties" class="muted small">← Properties</a><h1>Import and export</h1><p class="muted">Move listings in and out of the site with a spreadsheet (CSV, opens in Excel and Google Sheets).</p></div>
      </header>
      <div class="cols">
        <section class="card pad">
          <h2>Export</h2>
          <p class="muted">Download every property, including hidden ones, with its photo links.</p>
          <a class="b b-primary" href="/admin/properties/export.csv">Download all properties</a>
        </section>
        <section class="card pad">
          <h2>Template</h2>
          <p class="muted">A blank sheet with the right columns and one example row.</p>
          <a class="b" href="/admin/properties/template.csv">Download template</a>
        </section>
      </div>
      <section class="card pad">
        <h2>Import</h2>
        <form method="post" action="/admin/properties/import" enctype="multipart/form-data" data-import>
          <label class="f f-wide drop"><span>Spreadsheet file (.csv)</span><input type="file" name="file" accept=".csv,text/csv" required /></label>
          <button class="b b-primary" type="submit">Import</button>
          <div class="import-progress" data-progress hidden></div>
        </form>
        {result && <ImportSummary r={result} />}
        <details class="help">
          <summary>How importing works</summary>
          <ul>
            <li><b>ref</b> is your own reference code (e.g. UK-1042 or 1111290M). It is shown on the website exactly as you enter it.</li>
            <li>A row whose <b>id</b>, <b>ref</b> or <b>slug</b> matches an existing property <b>updates</b> it. Any other row <b>creates</b> a new one. Leave <b>id</b> empty for new properties; it is filled in by the export.</li>
            <li>Leave a cell empty to keep what is already there (for new properties, sensible defaults are used). <b>title</b> is required for new rows.</li>
            <li><b>purpose</b>: sale or rent. <b>status</b>: ready or offplan. <b>rent_term</b>: monthly or yearly. <b>category</b>: residential or commercial.</li>
            <li><b>type</b>: {PROPERTY_TYPES.join(', ')}.</li>
            <li><b>country</b> and <b>city</b> by name. New ones are added to Locations automatically.</li>
            <li><b>featured</b> and <b>published</b>: yes or no.</li>
            <li><b>features</b>: separate items with <code>|</code>, e.g. <code>Sea view | Pool | Parking</code>.</li>
            <li><b>photos</b>: image links separated by <code>|</code>. The first one is the cover. Filling this cell replaces the property's photos; leaving it empty keeps them. To upload photo files instead, use <a href="/admin/photos">Bulk photos</a>.</li>
            <li>Save from Excel as <b>CSV UTF-8</b> so accents and Arabic text stay intact.</li>
          </ul>
        </details>
      </section>
    </>
  );
}

type ImportResult = { created: number; updated: number; errors: string[] };

function ImportSummary({ r }: { r: ImportResult }) {
  return (
    <div class="import-summary">
      <p class={r.errors.length ? 'alert' : 'flash'}>
        {r.created} created, {r.updated} updated{r.errors.length ? `, ${r.errors.length} rows skipped` : ''}.
      </p>
      {r.errors.length > 0 && <ul class="small">{r.errors.slice(0, 50).map((e) => <li>{e}</li>)}</ul>}
    </div>
  );
}

function PhotosPage({ props }: { props: Pick<Property, 'id' | 'title' | 'slug' | 'ref_code'>[] }) {
  return (
    <>
      <header class="page-head">
        <div><a href="/admin/properties" class="muted small">← Properties</a><h1>Bulk photos</h1><p class="muted">Upload many photos at once. Each photo is shrunk in your browser and attached to the right listing.</p></div>
      </header>
      <section class="card pad">
        <form method="post" action="/admin/photos/upload" enctype="multipart/form-data" data-bulk-photos>
          <label class="f f-wide"><span>Attach to</span>
            <select name="property_id">
              <option value="">Match each photo by its file name (recommended)</option>
              {props.map((p) => <option value={String(p.id)}>{refLabel(p)} · {p.title}</option>)}
            </select>
          </label>
          <label class="f f-wide drop"><span>Photos</span><input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required /></label>
          <button class="b b-primary" type="submit">Upload photos</button>
        </form>
        <ul class="upload-log" data-log></ul>
        <details class="help" open>
          <summary>Naming photos so they match automatically</summary>
          <ul>
            <li>Start the file name with the listing's <b>reference</b>: <code>UK-1042.jpg</code>, <code>UK-1042-2.jpg</code>, <code>UK-1042 kitchen.jpg</code> all go to listing UK-1042. Listings without their own reference use their number: <code>12.jpg</code> goes to #0012.</li>
            <li>Or start it with the listing's <b>web address</b> (slug): <code>broummana-stone-villa-1.jpg</code>.</li>
            <li>Photos are added after the existing ones. A listing with no photos gets its first upload as the cover.</li>
            <li>Ref numbers are shown in the Properties list and in the export.</li>
          </ul>
        </details>
      </section>
    </>
  );
}

// ---------- Import logic ----------
async function importRows(c: C, rows: Row[]): Promise<ImportResult> {
  const db = c.env.DB;
  const origin = new URL(c.req.url).origin;
  const res: ImportResult = { created: 0, updated: 0, errors: [] };
  const [countriesR, citiesR, propsR] = await db.batch([
    db.prepare('SELECT * FROM countries'),
    db.prepare('SELECT * FROM cities'),
    db.prepare('SELECT id, slug, ref_code FROM properties'),
  ]);
  const countries = countriesR.results as Country[];
  const cities = citiesR.results as City[];
  type Lite = { id: number; slug: string; ref_code: string };
  const lite = propsR.results as Lite[];
  const byId = new Map(lite.map((p) => [p.id, p]));
  const bySlug = new Map(lite.map((p) => [p.slug, p]));
  const norm = (v: string) => v.trim().replace(/^#/, '').toLowerCase();
  const byRef = new Map(lite.filter((p) => p.ref_code).map((p) => [norm(p.ref_code), p]));

  for (const [i, r] of rows.entries()) {
    const line = r.__line ?? String(i + 2);
    try {
      const id0 = intOrNull(r.id);
      const refIn = (r.ref ?? '').trim();
      const existing =
        (id0 != null && byId.get(id0)) ||
        (refIn && byRef.get(norm(refIn))) ||
        (r.id === undefined && /^#?0*\d+$/.test(refIn) && byId.get(Number(refIn.replace(/^#/, '')))) ||
        (r.slug?.trim() && bySlug.get(slugify(r.slug))) ||
        null;
      const cur = existing ? await db.prepare('SELECT * FROM properties WHERE id = ?').bind(existing.id).first<Property>() : null;
      const title = (r.title ?? '').trim() || cur?.title || '';
      if (!title) { res.errors.push(`Row ${line}: title is missing.`); continue; }

      const pv = (r.purpose ?? '').toLowerCase();
      const purpose = /rent/.test(pv) ? 'rent' : /sale|sell|buy/.test(pv) ? 'sale' : cur?.purpose ?? 'sale';
      const sv = (r.status ?? '').toLowerCase().replace(/[\s-]/g, '');
      const status = purpose === 'rent' ? 'ready' : sv === 'offplan' ? 'offplan' : sv === 'ready' ? 'ready' : cur?.status ?? 'ready';
      const tv = (r.rent_term ?? '').toLowerCase();
      const rent_term = purpose === 'rent' ? (/year|annual/.test(tv) ? 'yearly' : /month/.test(tv) ? 'monthly' : cur?.rent_term ?? 'monthly') : null;
      const cv = (r.category ?? '').toLowerCase();
      const category = /commer/.test(cv) ? 'commercial' : /resid/.test(cv) ? 'residential' : cur?.category ?? 'residential';
      const typeIn = (r.type ?? '').trim();
      const type = typeIn ? PROPERTY_TYPES.find((t) => t.toLowerCase() === typeIn.toLowerCase()) ?? typeIn : cur?.type ?? 'Apartment';

      // Location
      let country_id = cur?.country_id ?? null;
      let city_id = cur?.city_id ?? null;
      const countryName = (r.country ?? '').trim();
      if (countryName) {
        let co = countries.find((x) => x.name.toLowerCase() === countryName.toLowerCase() || x.slug === slugify(countryName));
        if (!co) {
          const slug = slugify(countryName);
          const row = await db.prepare('INSERT INTO countries (slug, name, sort) VALUES (?, ?, (SELECT COALESCE(MAX(sort),0)+1 FROM countries)) RETURNING *').bind(slug, countryName).first<Country>();
          co = row!;
          countries.push(co);
        }
        if (co.id !== country_id) city_id = null;
        country_id = co.id;
      }
      const cityName = (r.city ?? '').trim();
      if (cityName && country_id) {
        let ci = cities.find((x) => x.country_id === country_id && x.name.toLowerCase() === cityName.toLowerCase());
        if (!ci) {
          ci = (await db.prepare('INSERT INTO cities (country_id, name) VALUES (?, ?) RETURNING *').bind(country_id, cityName).first<City>())!;
          cities.push(ci);
        }
        city_id = ci.id;
      }

      const num = (k: 'price' | 'bedrooms' | 'bathrooms' | 'size_m2') => ((r[k] ?? '').trim() ? intOrNull(r[k]) : cur ? cur[k] : null);
      const d = {
        title,
        purpose, status, rent_term, category, type, country_id, city_id,
        neighborhood: (r.neighborhood ?? '').trim() || cur?.neighborhood || '',
        price: num('price') ?? 0,
        bedrooms: num('bedrooms'),
        bathrooms: num('bathrooms'),
        size_m2: num('size_m2'),
        description: (r.description ?? '').trim() || cur?.description || '',
        features: (r.features ?? '').trim() ? splitList(r.features).join('\n') : cur?.features || '',
        featured: yes(r.featured, !!cur?.featured) ? 1 : 0,
        published: yes(r.published, cur ? !!cur.published : true) ? 1 : 0,
      };

      let id: number;
      if (cur) {
        id = cur.id;
        await db.prepare(
          `UPDATE properties SET title=?, purpose=?, status=?, rent_term=?, category=?, type=?, country_id=?, city_id=?, neighborhood=?, price=?, bedrooms=?, bathrooms=?, size_m2=?, description=?, features=?, featured=?, published=?, updated_at=datetime('now') WHERE id=?`,
        ).bind(d.title, d.purpose, d.status, d.rent_term, d.category, d.type, d.country_id, d.city_id, d.neighborhood, d.price, d.bedrooms, d.bathrooms, d.size_m2, d.description, d.features, d.featured, d.published, id).run();
        res.updated++;
      } else {
        let slug = slugify((r.slug ?? '').trim() || title);
        for (let n = 2; bySlug.has(slug); n++) slug = `${slugify((r.slug ?? '').trim() || title)}-${n}`;
        const row = await db.prepare(
          `INSERT INTO properties (slug, title, purpose, status, rent_term, category, type, country_id, city_id, neighborhood, price, bedrooms, bathrooms, size_m2, description, features, featured, published)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
        ).bind(slug, d.title, d.purpose, d.status, d.rent_term, d.category, d.type, d.country_id, d.city_id, d.neighborhood, d.price, d.bedrooms, d.bathrooms, d.size_m2, d.description, d.features, d.featured, d.published).first<{ id: number }>();
        id = row!.id;
        byId.set(id, { id, slug, ref_code: '' });
        bySlug.set(slug, { id, slug, ref_code: '' });
        res.created++;
      }

      // The spreadsheet's own reference is kept exactly as entered.
      if (refIn && !(/^#?0*\d+$/.test(refIn) && Number(refIn.replace(/^#/, '')) === id)) {
        await db.prepare('UPDATE properties SET ref_code = ? WHERE id = ?').bind(refIn.slice(0, 40), id).run();
        byRef.set(norm(refIn), { id, slug: byId.get(id)?.slug ?? '', ref_code: refIn });
      }

      // Photos: a filled cell replaces the list.
      const urls = splitList(r.photos);
      if (urls.length) {
        const wanted = urls.map((u) => photoFromImport(u, origin)).filter((u): u is string => !!u);
        const bad = urls.length - wanted.length;
        if (bad) res.errors.push(`Row ${line}: ${bad} photo link(s) ignored (links must start with https://).`);
        const old = (await db.prepare('SELECT src FROM property_images WHERE property_id = ?').bind(id).all<{ src: string }>()).results;
        for (const o of old) if (isStoredKey(o.src) && !wanted.includes(o.src)) await deleteMedia(db, o.src);
        await db.batch([
          db.prepare('DELETE FROM property_images WHERE property_id = ?').bind(id),
          ...wanted.map((src, n) => db.prepare('INSERT INTO property_images (property_id, src, sort) VALUES (?,?,?)').bind(id, src, n)),
          db.prepare('UPDATE properties SET cover_image = ? WHERE id = ?').bind(wanted[0] ?? '', id),
        ]);
      }
    } catch (e) {
      res.errors.push(`Row ${line}: ${(e as Error).message}`);
    }
  }
  return res;
}

function rowsFromCsv(text: string): { rows: (Row & { __line?: string })[]; error?: string } {
  const table = parseCsv(text);
  if (table.length < 1) return { rows: [], error: 'The file is empty.' };
  const header = table[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const alias: Record<string, string> = { reference: 'ref', ref_no: 'ref', ref_code: 'ref', reference_code: 'ref', code: 'ref', size: 'size_m2', area: 'size_m2', beds: 'bedrooms', baths: 'bathrooms', images: 'photos', photo_urls: 'photos', neighbourhood: 'neighborhood', visible: 'published' };
  const keys = header.map((h) => alias[h] ?? h);
  if (!keys.includes('title') && !keys.includes('ref') && !keys.includes('slug')) {
    return { rows: [], error: 'Could not find the column headers. Start from the template so the first row has title, price, and so on.' };
  }
  const rows = table.slice(1).map((cells, i) => {
    const r: Row & { __line?: string } = { __line: String(i + 2) };
    keys.forEach((k, j) => { if ((COLUMNS as readonly string[]).includes(k)) (r as Record<string, string>)[k] = cells[j] ?? ''; });
    return r;
  });
  return { rows };
}

// ---------- Photo matching ----------
function matchProperty<T extends { id: number; slug: string; ref_code?: string }>(filename: string, props: T[]) {
  const base = filename.replace(/\.[a-z0-9]+$/i, '').toLowerCase().trim();
  // Your own reference code first: "1111290M.jpg", "UK-1042 kitchen.jpg", "UK-1042-2.jpg".
  const byCode = props
    .filter((p) => p.ref_code && p.ref_code.trim())
    .filter((p) => {
      const code = p.ref_code!.trim().replace(/^#/, '').toLowerCase();
      return base === code || (base.startsWith(code) && /^[\s_\-(.]/.test(base.slice(code.length)));
    })
    .sort((a, b) => b.ref_code!.length - a.ref_code!.length)[0];
  if (byCode) return byCode;
  const m = base.match(/^#?0*(\d+)(?:\D|$)/);
  if (m) {
    const p = props.find((x) => x.id === Number(m[1]));
    if (p) return p;
  }
  const slugged = slugify(base);
  return props.filter((p) => slugged === p.slug || slugged.startsWith(`${p.slug}-`)).sort((a, b) => b.slug.length - a.slug.length)[0] ?? null;
}

async function attachPhoto(c: C, file: File, prop: { id: number }) {
  const db = c.env.DB;
  const key = await putMedia(db, file, `properties/${prop.id}`);
  if (!key) return false;
  await db.batch([
    db.prepare('INSERT INTO property_images (property_id, src, sort) VALUES (?, ?, (SELECT COALESCE(MAX(sort), -1) + 1 FROM property_images WHERE property_id = ?))').bind(prop.id, key, prop.id),
    db.prepare("UPDATE properties SET cover_image = ?, updated_at = datetime('now') WHERE id = ? AND cover_image = ''").bind(key, prop.id),
  ]);
  return true;
}

// ---------- Routes ----------
export function registerImportExport(app: Hono<{ Bindings: Env }>, page: PageFn) {
  app.get('/properties/export.csv', async (c) => {
    const origin = new URL(c.req.url).origin;
    const [props, imgs] = await c.env.DB.batch([
      c.env.DB.prepare(`SELECT p.*, c.name AS country_name, ci.name AS city_name FROM properties p LEFT JOIN countries c ON c.id = p.country_id LEFT JOIN cities ci ON ci.id = p.city_id ORDER BY p.id`),
      c.env.DB.prepare('SELECT property_id, src FROM property_images ORDER BY property_id, sort, id'),
    ]);
    const photos = new Map<number, string[]>();
    for (const i of imgs.results as { property_id: number; src: string }[]) {
      if (!photos.has(i.property_id)) photos.set(i.property_id, []);
      photos.get(i.property_id)!.push(photoForExport(i.src, origin));
    }
    const rows = (props.results as Property[]).map((p) => {
      const ph = photos.get(p.id) ?? [];
      const cover = photoForExport(p.cover_image, origin);
      if (cover && ph.includes(cover)) ph.splice(ph.indexOf(cover), 1), ph.unshift(cover);
      return [
        p.ref_code, p.id, p.slug, p.title, p.purpose, p.status, p.rent_term ?? '', p.category, p.type, p.country_name ?? '', p.city_name ?? '', p.neighborhood,
        p.price, p.bedrooms, p.bathrooms, p.size_m2, p.featured ? 'yes' : 'no', p.published ? 'yes' : 'no',
        p.features.split('\n').map((x) => x.trim()).filter(Boolean).join(LIST_SEP), ph.join(LIST_SEP), p.description,
      ];
    });
    const date = new Date().toISOString().slice(0, 10);
    return download(toCsv([[...COLUMNS], ...rows]), `properties-${date}.csv`);
  });

  app.get('/properties/template.csv', () => {
    const example = ['UK-1001', '', '', 'Sea-view apartment in Jounieh', 'sale', 'ready', '', 'residential', 'Apartment', 'Lebanon', 'Jounieh', 'Kaslik', '350000', '3', '2', '180', 'no', 'yes', 'Sea view | Parking | Generator', 'https://example.com/photo-1.jpg | https://example.com/photo-2.jpg', 'Bright apartment with a wide balcony.\n\nWalking distance to the marina.'];
    return download(toCsv([[...COLUMNS], example]), 'properties-template.csv');
  });

  app.get('/properties/import', (c) => page(c, 'Import and export', <ImportPage />));

  // Without JavaScript: one request for the whole file.
  app.post('/properties/import', async (c) => {
    const b = await c.req.parseBody();
    const file = b.file;
    if (!(file instanceof File) || !file.size) return page(c, 'Import and export', <ImportPage result={{ created: 0, updated: 0, errors: ['Choose a CSV file first.'] }} />);
    const { rows, error } = rowsFromCsv(await file.text());
    if (error) return page(c, 'Import and export', <ImportPage result={{ created: 0, updated: 0, errors: [error] }} />);
    const result = await importRows(c, rows);
    return page(c, 'Import and export', <ImportPage result={result} />);
  });

  // With JavaScript: parse once, then import in small batches (keeps each request within D1 limits).
  app.post('/properties/import/parse', async (c) => {
    const b = await c.req.parseBody();
    if (!(b.file instanceof File)) return c.json({ error: 'Choose a CSV file first.' }, 400);
    const { rows, error } = rowsFromCsv(await b.file.text());
    if (error) return c.json({ error }, 400);
    if (rows.length > 2000) return c.json({ error: 'That file has more than 2,000 rows. Split it into smaller files.' }, 400);
    return c.json({ rows });
  });

  app.post('/properties/import/rows', async (c) => {
    const body = await c.req.json<{ rows: Row[] }>().catch(() => ({ rows: [] as Row[] }));
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 10) : [];
    return c.json(await importRows(c, rows));
  });

  app.get('/photos', async (c) => {
    const props = (await c.env.DB.prepare('SELECT id, title, slug, ref_code FROM properties ORDER BY id DESC').all<Pick<Property, 'id' | 'title' | 'slug' | 'ref_code'>>()).results;
    return page(c, 'Bulk photos', <PhotosPage props={props} />);
  });

  app.post('/photos/upload', async (c) => {
    const b = await c.req.parseBody({ all: true });
    const files = ([] as unknown[]).concat(b.photos ?? []).filter((f): f is File => f instanceof File && f.size > 0);
    const fixedId = Number(b.property_id) || null;
    const props = (await c.env.DB.prepare('SELECT id, slug, title, ref_code FROM properties').all<{ id: number; slug: string; title: string; ref_code: string }>()).results;
    const results: { file: string; ok: boolean; message: string }[] = [];
    for (const f of files.slice(0, 40)) {
      const prop = fixedId ? props.find((p) => p.id === fixedId) : matchProperty(f.name, props);
      if (!prop) { results.push({ file: f.name, ok: false, message: 'No listing matches this file name.' }); continue; }
      const ok = await attachPhoto(c, f, prop);
      results.push({ file: f.name, ok, message: ok ? `Added to ${refLabel(prop)} ${prop.title}` : 'Not a supported image, or larger than 8 MB.' });
    }
    if (c.req.header('accept')?.includes('application/json')) return c.json({ results });
    return page(c, 'Bulk photos', (
      <>
        <header class="page-head"><div><a href="/admin/photos" class="muted small">← Bulk photos</a><h1>Upload results</h1></div></header>
        <section class="card pad"><ul class="upload-log">{results.map((r) => <li class={r.ok ? 'ok' : 'bad'}><b>{r.file}</b> {r.message}</li>)}</ul></section>
      </>
    ));
  });
}
