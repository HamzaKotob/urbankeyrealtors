import { Hono, type Context } from 'hono';
import { getMe } from '../lib/users';
import type { Env } from '../lib/types';
import {
  getCities, getCountries, getFaqs, getFeatured, getImages, getPropertyBySlug, getRelated, getServices, getSettings, searchProperties,
  type PropertyFilters,
} from '../lib/db';
import { imageUrl, locationLabel, priceLabel, refLabel } from '../lib/format';
import { notifyAgency } from '../lib/mail';
import { getLatestInsights } from './insights';
import { Layout } from '../views/layout';
import { AboutPage, ContactPage, GalleryPage, HomePage, ListPropertyPage, ListingsPage, PropertyPage } from '../views/public';

export const publicRoutes = new Hono<{ Bindings: Env }>();

const FILTER_KEYS: (keyof PropertyFilters)[] = ['purpose', 'term', 'status', 'rent_term', 'category', 'type', 'country', 'city', 'min', 'max', 'beds', 'q', 'sort', 'page'];

function readFilters(url: string): PropertyFilters {
  const sp = new URL(url).searchParams;
  const f: PropertyFilters = {};
  for (const k of FILTER_KEYS) {
    const v = sp.get(k)?.trim();
    if (v) f[k] = v.slice(0, 100);
  }
  return f;
}

async function base(c: Context<{ Bindings: Env }>) {
  const [s, countries, me] = await Promise.all([getSettings(c.env.DB), getCountries(c.env.DB), getMe(c)]);
  return { s, countries, me };
}

const clean = (v: unknown, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

publicRoutes.get('/', async (c) => {
  const db = c.env.DB;
  const [{ s, countries, me }, cities, featured, services, countRows] = await Promise.all([
    base(c),
    getCities(db),
    getFeatured(db, 6),
    getServices(db),
    db.prepare('SELECT c.slug, COUNT(p.id) AS n FROM countries c LEFT JOIN properties p ON p.country_id = c.id AND p.published = 1 GROUP BY c.id').all<{ slug: string; n: number }>(),
  ]);
  const insights = await getLatestInsights(db, 3).catch(() => []);
  const counts = Object.fromEntries(countRows.results.map((r) => [r.slug, r.n]));
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/" overlayHeader image={featured[0] ? imageUrl(featured[0].cover_image) : undefined}>
      <HomePage s={s} featured={featured} countries={countries} cities={cities} services={services} counts={counts} insights={insights} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        '@context': 'https://schema.org', '@type': 'RealEstateAgent',
        name: s.site_name, url: c.env.SITE_URL || new URL(c.req.url).origin,
        logo: `${c.env.SITE_URL || new URL(c.req.url).origin}/img/logo-large.png`,
        image: `${c.env.SITE_URL || new URL(c.req.url).origin}/img/hero.jpg`,
        description: s.seo_description || s.tagline,
        telephone: s.phone_primary || undefined, email: s.email || undefined,
        address: s.address ? { '@type': 'PostalAddress', streetAddress: s.address } : undefined,
        areaServed: countries.map((co) => co.name),
        sameAs: [s.instagram, s.facebook, s.linkedin].filter(Boolean),
      }).replace(/</g, '\\u003c') }} />
    </Layout>,
  );
});

publicRoutes.get('/properties', async (c) => {
  const f = readFilters(c.req.url);
  const [{ s, countries, me }, cities, result] = await Promise.all([base(c), getCities(c.env.DB), searchProperties(c.env.DB, f)]);
  const heading = f.purpose === 'sale' ? 'Properties for sale' : f.purpose === 'rent' ? 'Properties for rent' : f.status === 'offplan' || f.term === 'offplan' ? 'Off-plan projects' : 'Find your next property';
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/properties" title={heading}>
      <ListingsPage s={s} f={f} result={result} countries={countries} cities={cities} heading={heading} intro="Filter by buying or renting, ready or off-plan, monthly or yearly rent, residential or commercial, country, city, price and bedrooms." />
    </Layout>,
  );
});

publicRoutes.get('/property/:slug', async (c) => {
  const db = c.env.DB;
  const p = await getPropertyBySlug(db, c.req.param('slug'));
  if (!p || !p.published) return c.notFound();
  const [{ s, countries, me }, images, related] = await Promise.all([base(c), getImages(db, p.id), getRelated(db, p)]);
  const sent = new URL(c.req.url).searchParams.get('sent') === '1';
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: p.title,
    url: c.req.url.split('?')[0],
    image: images.map((i) => new URL(imageUrl(i.src), c.req.url).toString()),
    description: p.description.slice(0, 300),
    offers: { '@type': 'Offer', price: p.price, priceCurrency: 'USD' },
  };
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/properties" title={p.title} description={`${priceLabel(p, s)} · ${locationLabel(p)}. ${p.description.slice(0, 140)}`} image={new URL(imageUrl(p.cover_image), c.req.url).toString()}>
      <PropertyPage s={s} p={p} images={images} related={related} sent={sent} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
    </Layout>,
  );
});

publicRoutes.post('/property/:slug/inquire', async (c) => {
  const p = await getPropertyBySlug(c.env.DB, c.req.param('slug'));
  if (!p) return c.notFound();
  const b = await c.req.parseBody();
  if (clean(b.website)) return c.redirect(`/property/${p.slug}?sent=1`, 303); // bot
  const name = clean(b.name, 120), email = clean(b.email, 200);
  if (!name || !validEmail(email)) return c.redirect(`/property/${p.slug}`, 303);
  await c.env.DB.prepare('INSERT INTO inquiries (kind, name, email, phone, message, property_id) VALUES (?,?,?,?,?,?)')
    .bind('property', name, email, clean(b.phone, 60), clean(b.message), p.id).run();
  const origin = new URL(c.req.url).origin;
  const mail = notifyAgency(c.env, await getSettings(c.env.DB), origin, {
    subject: `New enquiry about ${refLabel(p)}: ${p.title}`,
    intro: 'A visitor sent an enquiry about a property on the website.',
    rows: [['Name', name], ['Email', email], ['Phone', clean(b.phone, 60)], ['Property', `${p.title} (ref ${refLabel(p)})`], ['Link', `${origin}/property/${p.slug}`], ['Message', clean(b.message)]],
    replyTo: email, replyName: name,
  });
  if (mail) c.executionCtx.waitUntil(mail);
  return c.redirect(`/property/${p.slug}?sent=1#main`, 303);
});

publicRoutes.get('/gallery', async (c) => {
  const [{ s, countries, me }, rows] = await Promise.all([
    base(c),
    c.env.DB.prepare('SELECT i.src, p.slug, p.title FROM property_images i JOIN properties p ON p.id = i.property_id WHERE p.published = 1 ORDER BY p.featured DESC, p.created_at DESC, i.sort LIMIT 120').all<{ src: string; slug: string; title: string }>(),
  ]);
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/gallery" title="Gallery">
      <GalleryPage items={rows.results} />
    </Layout>,
  );
});

publicRoutes.get('/about', async (c) => {
  const [{ s, countries, me }, services] = await Promise.all([base(c), getServices(c.env.DB)]);
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/about" title="About us" description={s.about_title}>
      <AboutPage s={s} services={services} />
    </Layout>,
  );
});

publicRoutes.get('/contact', async (c) => {
  const [{ s, countries, me }, faqs] = await Promise.all([base(c), getFaqs(c.env.DB)]);
  const sent = new URL(c.req.url).searchParams.get('sent') === '1';
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/contact" title="Contact us">
      <ContactPage s={s} faqs={faqs} sent={sent} />
    </Layout>,
  );
});

publicRoutes.post('/contact', async (c) => {
  const b = await c.req.parseBody();
  if (clean(b.website)) return c.redirect('/contact?sent=1', 303);
  const name = clean(b.name, 120), email = clean(b.email, 200), message = clean(b.message);
  if (!name || !validEmail(email) || !message) {
    const [{ s, countries, me }, faqs] = await Promise.all([base(c), getFaqs(c.env.DB)]);
    return c.html(
      <Layout s={s} me={me} countries={countries} path="/contact" title="Contact us">
        <ContactPage s={s} faqs={faqs} error="Please add your name, a valid email and a message." />
      </Layout>,
      400,
    );
  }
  await c.env.DB.prepare('INSERT INTO inquiries (kind, name, email, phone, subject, message) VALUES (?,?,?,?,?,?)')
    .bind('contact', name, email, clean(b.phone, 60), clean(b.subject, 200), message).run();
  const mail = notifyAgency(c.env, await getSettings(c.env.DB), new URL(c.req.url).origin, {
    subject: `New contact message from ${name}${clean(b.subject, 200) ? `: ${clean(b.subject, 200)}` : ''}`,
    intro: 'A visitor sent a message through the contact form on the website.',
    rows: [['Name', name], ['Email', email], ['Phone', clean(b.phone, 60)], ['Subject', clean(b.subject, 200)], ['Message', message]],
    replyTo: email, replyName: name,
  });
  if (mail) c.executionCtx.waitUntil(mail);
  return c.redirect('/contact?sent=1', 303);
});

publicRoutes.get('/list-your-property', async (c) => {
  const { s, countries, me } = await base(c);
  const q = new URL(c.req.url).searchParams;
  const sent = q.get('sent') === '1', forDev = q.get('for') === 'developer';
  return c.html(
    <Layout s={s} me={me} countries={countries} path="/list-your-property" title={forDev ? 'List your project' : 'List your property'}>
      <ListPropertyPage s={s} countries={countries} sent={sent} forDev={forDev} />
    </Layout>,
  );
});

publicRoutes.post('/list-your-property', async (c) => {
  const b = await c.req.parseBody();
  const dev = b.listed_by === 'developer';
  const back = dev ? '/list-your-property?for=developer' : '/list-your-property';
  const done = `${back}${dev ? '&' : '?'}sent=1`;
  if (clean(b.website)) return c.redirect(done, 303);
  const name = clean(b.name, 120), email = clean(b.email, 200), phone = clean(b.phone, 60), message = clean(b.message);
  if (!name || !validEmail(email)) return c.redirect(back, 303);
  const origin = new URL(c.req.url).origin;
  if (dev) {
    const meta = {
      listed_by: 'Developer',
      company: clean(b.company, 120),
      project: clean(b.project, 120),
      stage: clean(b.stage, 40),
      country: clean(b.country, 80),
      city: clean(b.city, 80),
      category: clean(b.type, 40),
      units: clean(b.units, 10),
      prices_from: clean(b.price, 20),
      handover: clean(b.handover, 40),
    };
    await c.env.DB.prepare('INSERT INTO inquiries (kind, name, email, phone, subject, message, meta) VALUES (?,?,?,?,?,?,?)')
      .bind('listing', name, email, phone, `Developer project: ${meta.project || meta.company}`, message, JSON.stringify(meta)).run();
    const mail = notifyAgency(c.env, await getSettings(c.env.DB), origin, {
      subject: `New developer project: ${meta.project || meta.company}${meta.company && meta.project ? ` by ${meta.company}` : ''}`,
      intro: 'A developer sent a project through "List your property" on the website.',
      rows: [
        ['Company', meta.company], ['Contact person', name], ['Email', email], ['Phone', phone],
        ['Project', meta.project], ['Stage', meta.stage], ['Country', meta.country], ['City / area', meta.city],
        ['Category', meta.category], ['Units', meta.units], ['Prices from (USD)', meta.prices_from], ['Handover', meta.handover],
        ['About the project', message],
      ],
      replyTo: email, replyName: name,
    });
    if (mail) c.executionCtx.waitUntil(mail);
    return c.redirect(done, 303);
  }
  const meta = {
    listed_by: 'Owner',
    wants_to: clean(b.purpose, 20),
    country: clean(b.country, 80),
    city: clean(b.city, 80),
    type: clean(b.type, 80),
    asking_price: clean(b.price, 20),
  };
  await c.env.DB.prepare('INSERT INTO inquiries (kind, name, email, phone, subject, message, meta) VALUES (?,?,?,?,?,?,?)')
    .bind('listing', name, email, phone, `Owner wants to ${meta.wants_to === 'rent' ? 'rent out' : 'sell'}`, message, JSON.stringify(meta)).run();

  // Email the agency about the new request (sent in the background so the visitor doesn't wait).
  const mail = notifyAgency(c.env, await getSettings(c.env.DB), origin, {
    subject: `New property listing request from ${name}`,
    intro: 'A property owner sent a "List your property" request on the website.',
    rows: [
      ['Name', name], ['Email', email], ['Phone', phone],
      ['Wants to', meta.wants_to === 'rent' ? 'Rent it out' : 'Sell'],
      ['Country', meta.country], ['City / area', meta.city], ['Property type', meta.type],
      ['Asking price (USD)', meta.asking_price], ['Details', message],
    ],
    replyTo: email, replyName: name,
  });
  if (mail) c.executionCtx.waitUntil(mail);
  return c.redirect(done, 303);
});

publicRoutes.get('/robots.txt', (c) => {
  const origin = c.env.SITE_URL?.replace(/\/$/, '') || new URL(c.req.url).origin;
  if (new URL(c.req.url).hostname.endsWith('.workers.dev')) return c.text('User-agent: *\nDisallow: /\n');
  return c.text(`User-agent: *\nDisallow: /admin\nDisallow: /account\nDisallow: /login\nDisallow: /signup\nDisallow: /wishlist\nSitemap: ${origin}/sitemap.xml\n`);
});

publicRoutes.get('/sitemap.xml', async (c) => {
  const origin = c.env.SITE_URL?.replace(/\/$/, '') || new URL(c.req.url).origin;
  const [countries, props, insights] = await Promise.all([
    getCountries(c.env.DB),
    c.env.DB.prepare('SELECT slug, updated_at FROM properties WHERE published = 1').all<{ slug: string; updated_at: string }>(),
    c.env.DB.prepare('SELECT slug, updated_at FROM insights WHERE published = 1').all<{ slug: string; updated_at: string }>(),
  ]);
  const urls = [
    ...['/', '/properties', '/gallery', '/about', '/contact', '/list-your-property', '/blog'].map((u) => `<url><loc>${origin}${u}</loc></url>`),
    ...countries.map((co) => `<url><loc>${origin}/${co.slug}</loc></url>`),
    ...props.results.map((p) => `<url><loc>${origin}/property/${p.slug}</loc><lastmod>${p.updated_at.slice(0, 10)}</lastmod></url>`),
    ...insights.results.map((i) => `<url><loc>${origin}/blog/${i.slug}</loc><lastmod>${i.updated_at.slice(0, 10)}</lastmod></url>`),
  ];
  return c.body(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`, 200, { 'content-type': 'application/xml' });
});

// Country landing pages: /lebanon, /cyprus, /uae ...
publicRoutes.get('/:country{[a-z0-9-]+}', async (c) => {
  const slug = c.req.param('country');
  const { s, countries, me } = await base(c);
  const country = countries.find((co) => co.slug === slug);
  if (!country) return c.notFound();
  const f = { ...readFilters(c.req.url), country: slug };
  const [cities, result] = await Promise.all([getCities(c.env.DB), searchProperties(c.env.DB, f)]);
  return c.html(
    <Layout s={s} me={me} countries={countries} path={`/${slug}`} title={`Property in ${country.name}`} description={country.blurb}>
      <ListingsPage s={s} f={f} result={result} countries={countries} cities={cities} heading={`Property in ${country.name}`} intro={country.blurb} base={`/${slug}`} />
    </Layout>,
  );
});
