import { InsightsSection } from './insights';
import type { Insight } from '../lib/types';
import type { City, Country, Faq, Property, Service, Settings } from '../lib/types';
import type { PropertyFilters } from '../lib/db';
import { refLabel, imageUrl, lines, locationLabel, paragraphs, priceLabel, statusLabel, telLink, waLink } from '../lib/format';
import { useContext } from 'hono/jsx';
import { Field, Honeypot, MeContext, PropertyCard, SaveButton, SearchPanel } from './components';


function RichWithHeadings({ text }: { text: string }) {
  // "## Heading\nbody" blocks become heading + paragraph.
  return (
    <>
      {paragraphs(text).map((block) => {
        if (block.startsWith('## ')) {
          const [h, ...rest] = block.split('\n');
          return (
            <>
              <h2>{h.slice(3)}</h2>
              {rest.length > 0 && <p>{rest.join(' ')}</p>}
            </>
          );
        }
        return <p>{block}</p>;
      })}
    </>
  );
}

export function HomePage({ s, featured, countries, cities, services, counts, insights = [] }: { s: Settings; featured: Property[]; countries: Country[]; cities: City[]; services: Service[]; counts: Record<string, number>; insights?: Insight[] }) {
  const heroImage = imageUrl(s.hero_image || '/img/hero.jpg');
  return (
    <>
      <section class="hero" data-hero>
        <picture class="hero-bg">
          {heroImage === '/img/hero.jpg' && <source media="(max-width: 760px)" srcset="/img/hero-mobile.jpg" />}
          <img src={heroImage} alt="" fetchpriority="high" />
        </picture>
        <div class="wrap hero-inner">
          <p class="eyebrow">{s.hero_eyebrow}</p>
          <h1>{s.hero_title}</h1>
          <p class="lede">{s.hero_subtitle}</p>
        </div>
        <div class="wrap hero-search">
          <SearchPanel f={{}} countries={countries} cities={cities} compact />
        </div>
      </section>

      <section class="section">
        <div class="wrap">
          <div class="section-head">
            <div>
              <p class="eyebrow">Selected listings</p>
              <h2>Homes and spaces we would show a friend</h2>
            </div>
            <a href="/properties" class="link-arrow">See all properties</a>
          </div>
          <div class="grid">
            {featured.map((p) => <PropertyCard p={p} s={s} />)}
          </div>
        </div>
      </section>

      <section class="section section-tint">
        <div class="wrap">
          <div class="section-head">
            <div>
              <p class="eyebrow">Where we work</p>
              <h2>Three markets, one advisor</h2>
            </div>
          </div>
          <div class="countries">
            {countries.map((c) => (
              <a class="country" href={`/${c.slug}`}>
                <img src={imageUrl(c.image)} alt="" loading="lazy" />
                <div class="country-body">
                  <h3>{c.name}</h3>
                  <p>{c.blurb}</p>
                  <span class="country-count">{counts[c.slug] || 0} listings</span>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section class="section">
        <div class="wrap">
          <div class="section-head">
            <div>
              <p class="eyebrow">What we do</p>
              <h2>From the first viewing to the land registry</h2>
            </div>
            <a href="/about" class="link-arrow">How we work</a>
          </div>
          <ol class="services">
            {services.map((sv, i) => (
              <li>
                <span class="service-num">{String(i + 1).padStart(2, '0')}</span>
                <h3>{sv.title}</h3>
                <p>{sv.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <InsightsSection items={insights} />

      <CtaBand s={s} />
    </>
  );
}

export function CtaBand({ s }: { s: Settings }) {
  return (
    <section class="cta-band">
      <div class="wrap cta-inner">
        <div>
          <h2>{s.cta_title}</h2>
          <p>{s.cta_body}</p>
        </div>
        <div class="cta-actions">
          <a class="btn btn-primary" href="/list-your-property">List your property</a>
          {s.whatsapp && <a class="btn btn-ghost-light" href={waLink(s.whatsapp)}>WhatsApp us</a>}
        </div>
      </div>
    </section>
  );
}

function Pagination({ page, pages, f, base }: { page: number; pages: number; f: PropertyFilters; base: string }) {
  if (pages <= 1) return null;
  const href = (n: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v && k !== 'page') q.set(k, String(v));
    if (n > 1) q.set('page', String(n));
    const qs = q.toString();
    return `${base}${qs ? `?${qs}` : ''}`;
  };
  return (
    <nav class="pager" aria-label="Pages">
      {page > 1 && <a href={href(page - 1)}>Previous</a>}
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (n === page ? <span aria-current="page">{n}</span> : <a href={href(n)}>{n}</a>))}
      {page < pages && <a href={href(page + 1)}>Next</a>}
    </nav>
  );
}

export function ListingsPage({ s, f, result, countries, cities, heading, intro, base = '/properties' }: { s: Settings; f: PropertyFilters; result: { items: Property[]; total: number; page: number; pages: number }; countries: Country[]; cities: City[]; heading: string; intro?: string; base?: string }) {
  return (
    <>
      <section class="page-hero">
        <div class="wrap">
          <p class="eyebrow">Properties</p>
          <h1>{heading}</h1>
          {intro && <p class="lede">{intro}</p>}
        </div>
      </section>
      <section class="section section-tight" id="properties">
        <div class="wrap listings-layout">
          <aside>
            <SearchPanel f={f} countries={countries} cities={cities} />
          </aside>
          <div>
            <div class="results-bar">
              <p><strong>{result.total}</strong> {result.total === 1 ? 'property' : 'properties'}</p>
              <form method="get" action={base} class="sort-form">
                {Object.entries(f).filter(([k, v]) => v && k !== 'sort' && k !== 'page' && !(base !== '/properties' && k === 'country')).map(([k, v]) => <input type="hidden" name={k} value={String(v)} />)}
                <label>Sort
                  <select name="sort" data-autosubmit>
                    <option value="">Recommended</option>
                    <option value="price_asc" selected={f.sort === 'price_asc'}>Price, low to high</option>
                    <option value="price_desc" selected={f.sort === 'price_desc'}>Price, high to low</option>
                  </select>
                </label>
              </form>
            </div>
            {result.items.length ? (
              <div class="grid grid-2">
                {result.items.map((p) => <PropertyCard p={p} s={s} />)}
              </div>
            ) : (
              <div class="empty">
                <h2>Nothing matches yet</h2>
                <p>We often have off-market homes that are not on the website. Tell us what you are looking for and an advisor will get back to you.</p>
                <div class="empty-actions">
                  <a class="btn btn-primary" href="/contact">Ask an advisor</a>
                  <a class="btn btn-outline" href={base}>Clear filters</a>
                </div>
              </div>
            )}
            <Pagination page={result.page} pages={result.pages} f={f} base={base} />
          </div>
        </div>
      </section>
    </>
  );
}

export function PropertyPage({ s, p, images, related, sent }: { s: Settings; p: Property; images: { src: string }[]; related: Property[]; sent?: boolean }) {
  const gallery = images.length ? images : [{ src: p.cover_image }];
  const facts: [string, string | null][] = [
    ['Price', priceLabel(p, s)],
    ['Status', statusLabel(p)],
    ['Type', p.type],
    ['Category', p.category === 'commercial' ? 'Commercial' : 'Residential'],
    ['Bedrooms', p.bedrooms != null ? String(p.bedrooms) : null],
    ['Bathrooms', p.bathrooms != null ? String(p.bathrooms) : null],
    ['Floor area', p.size_m2 ? `${p.size_m2.toLocaleString('en-US')} m²` : null],
    ['Reference', refLabel(p)],
  ];
  const me = useContext(MeContext);
  const waText = `Hello, I am interested in "${p.title}" (ref ${refLabel(p)}).`;
  return (
    <>
      <section class="detail-head">
        <div class="wrap">
          <nav class="crumbs" aria-label="Breadcrumb">
            <a href="/properties">Properties</a>
            {p.country_slug && <> / <a href={`/${p.country_slug}`}>{p.country_name}</a></>}
            {p.city_name && <> / <span>{p.city_name}</span></>}
          </nav>
          <div class="detail-title">
            <div>
              <span class={`tag tag-inline tag-${p.purpose === 'rent' ? 'rent' : p.status}`}>{statusLabel(p)}</span>
              <h1>{p.title}</h1>
              <p class="card-loc">{locationLabel(p)}</p>
            </div>
            <div class="detail-price-wrap">
              <p class="detail-price">{priceLabel(p, s)}</p>
              <SaveButton p={p} variant="detail" />
            </div>
          </div>
        </div>
      </section>
      <section class={`wrap gallery-block ${gallery.length > 1 ? 'has-thumbs' : ''} ${gallery.every((g) => !g.src) ? 'no-photo' : ''}`} data-gallery>
        <div class="gallery-main">
          <img src={imageUrl(gallery[0].src)} alt={p.title} data-gallery-main />
          {gallery.length > 1 && <span class="gallery-count" data-gallery-count>1 / {gallery.length}</span>}
        </div>
        {gallery.length > 1 && (
          <div class="gallery-thumbs">
            {gallery.map((g, i) => (
              <button type="button" data-src={imageUrl(g.src)} aria-label={`Show photo ${i + 1}`} class={i === 0 ? 'active' : ''}>
                <img src={imageUrl(g.src)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </section>
      <section class="section section-tight">
        <div class="wrap detail-layout">
          <div class="detail-main">
            <dl class="facts">
              {facts.filter(([, v]) => v).map(([k, v]) => (
                <div><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <h2>About this property</h2>
            {paragraphs(p.description).map((t) => <p>{t}</p>)}
            {lines(p.features).length > 0 && (
              <>
                <h2>Features</h2>
                <ul class="features">{lines(p.features).map((f) => <li>{f}</li>)}</ul>
              </>
            )}
          </div>
          <aside class="detail-side">
            <div class="enquiry">
              <h2>Ask about this property</h2>
              {sent ? (
                <p class="notice notice-ok">Thank you. An advisor will contact you shortly.</p>
              ) : (
                <form method="post" action={`/property/${p.slug}/inquire`}>
                  <Field label="Name" name="name" required autocomplete="name" value={me?.name} />
                  <Field label="Email" name="email" type="email" required autocomplete="email" value={me?.email} />
                  <Field label="Phone or WhatsApp" name="phone" type="tel" autocomplete="tel" />
                  <label class="field">
                    <span>Message</span>
                    <textarea name="message" rows={4}>I would like to arrange a viewing of this property.</textarea>
                  </label>
                  <Honeypot />
                  <button class="btn btn-primary btn-block" type="submit">Send enquiry</button>
                </form>
              )}
              <div class="enquiry-alt">
                {s.whatsapp && <a class="btn btn-wa btn-block" href={waLink(s.whatsapp, waText)}>WhatsApp an advisor</a>}
                {s.phone_primary && <a class="btn btn-outline btn-block" href={telLink(s.phone_primary)}>Call {s.phone_primary}</a>}
              </div>
            </div>
          </aside>
        </div>
      </section>
      {related.length > 0 && (
        <section class="section section-tint">
          <div class="wrap">
            <div class="section-head"><h2>You might also like</h2></div>
            <div class="grid">{related.map((r) => <PropertyCard p={r} s={s} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}

export function GalleryPage({ items }: { items: { src: string; slug: string; title: string }[] }) {
  return (
    <>
      <section class="page-hero">
        <div class="wrap">
          <p class="eyebrow">Gallery</p>
          <h1>Inside our listings</h1>
          <p class="lede">A look at the homes and spaces we currently represent. Tap any photo to open its listing.</p>
        </div>
      </section>
      <section class="section section-tight">
        <div class="wrap masonry">
          {items.map((i) => (
            <a href={`/property/${i.slug}`} class="masonry-item">
              <img src={imageUrl(i.src)} alt={i.title} loading="lazy" />
              <span>{i.title}</span>
            </a>
          ))}
        </div>
      </section>
    </>
  );
}

export function AboutPage({ s, services }: { s: Settings; services: Service[] }) {
  return (
    <>
      <section class="page-hero">
        <div class="wrap">
          <p class="eyebrow">About us</p>
          <h1>{s.about_title}</h1>
        </div>
      </section>
      <section class="section section-tight">
        <div class="wrap prose-layout">
          <div class="prose"><RichWithHeadings text={s.about_body || ''} /></div>
          <aside class="values">
            <div><h3>Trust</h3><p>Verified listings and fees agreed in writing.</p></div>
            <div><h3>Care</h3><p>One advisor from the first call to handover.</p></div>
            <div><h3>Completion</h3><p>We finish the paperwork, not just the sale.</p></div>
          </aside>
        </div>
      </section>
      <section class="section section-tint">
        <div class="wrap">
          <div class="section-head"><div><p class="eyebrow">Services</p><h2>How we can help</h2></div></div>
          <ol class="services">
            {services.map((sv, i) => (
              <li><span class="service-num">{String(i + 1).padStart(2, '0')}</span><h3>{sv.title}</h3><p>{sv.body}</p></li>
            ))}
          </ol>
        </div>
      </section>
      <CtaBand s={s} />
    </>
  );
}

export function ContactPage({ s, faqs, sent, error }: { s: Settings; faqs: Faq[]; sent?: boolean; error?: string }) {
  return (
    <>
      <section class="page-hero">
        <div class="wrap">
          <p class="eyebrow">Contact</p>
          <h1>Talk to an advisor</h1>
          <p class="lede">Send us a message and we will reply within one working day. For anything urgent, WhatsApp is fastest.</p>
        </div>
      </section>
      <section class="section section-tight">
        <div class="wrap contact-layout">
          <div class="panel">
            {sent ? (
              <p class="notice notice-ok">Thank you, your message has been sent. We will be in touch soon.</p>
            ) : (
              <form method="post" action="/contact">
                {error && <p class="notice notice-err">{error}</p>}
                <div class="two-col">
                  <Field label="Name" name="name" required autocomplete="name" />
                  <Field label="Email" name="email" type="email" required autocomplete="email" />
                  <Field label="Phone or WhatsApp" name="phone" type="tel" autocomplete="tel" />
                  <Field label="Subject" name="subject" />
                </div>
                <label class="field">
                  <span>Message<em aria-hidden="true"> *</em></span>
                  <textarea name="message" rows={6} required></textarea>
                </label>
                <Honeypot />
                <button class="btn btn-primary" type="submit">Send message</button>
              </form>
            )}
          </div>
          <aside class="contact-side">
            <h2>Reach us directly</h2>
            <ul class="contact-list">
              {s.phone_primary && <li><span>Phone</span><a href={telLink(s.phone_primary)}>{s.phone_primary}</a></li>}
              {s.phone_secondary && <li><span>Phone</span><a href={telLink(s.phone_secondary)}>{s.phone_secondary}</a></li>}
              {s.whatsapp && <li><span>WhatsApp</span><a href={waLink(s.whatsapp)}>Start a chat</a></li>}
              {s.email && <li><span>Email</span><a href={`mailto:${s.email}`}>{s.email}</a></li>}
              {s.address && <li><span>Office</span>{s.address}</li>}
              {s.office_hours && <li><span>Hours</span>{s.office_hours}</li>}
            </ul>
          </aside>
        </div>
      </section>
      {faqs.length > 0 && (
        <section class="section section-tint">
          <div class="wrap faq-wrap">
            <h2>Frequently asked questions</h2>
            <div class="faqs">
              {faqs.map((f) => (
                <details>
                  <summary>{f.question}</summary>
                  <p>{f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

export function ListPropertyPage({ s, countries, sent, forDev }: { s: Settings; countries: Country[]; sent?: boolean; forDev?: boolean }) {
  return (
    <>
      <section class="page-hero">
        <div class="wrap">
          <p class="eyebrow">{forDev ? 'For developers' : 'For owners'}</p>
          <h1>{forDev ? 'Market your project with us' : s.cta_title}</h1>
          <p class="lede">{forDev ? 'Building in Lebanon, Cyprus or the UAE? Tell us about your project and our team will plan how to present and sell the units to our buyers.' : s.cta_body}</p>
        </div>
      </section>
      <section class="section section-tight">
        <div class="wrap narrow">
          <nav class="seg seg-links list-switch" aria-label="Who is listing">
            <a href="/list-your-property" class={forDev ? '' : 'on'} aria-current={forDev ? undefined : 'page'}>I own a property</a>
            <a href="/list-your-property?for=developer" class={forDev ? 'on' : ''} aria-current={forDev ? 'page' : undefined}>I am a developer</a>
          </nav>
          <div class="panel">
            {sent ? (
              <p class="notice notice-ok">{forDev ? 'Thank you. Our projects team has your details and will contact you within one working day.' : 'Thank you. We have your details and will call you within one working day.'}</p>
            ) : forDev ? (
              <form method="post" action="/list-your-property">
                <input type="hidden" name="listed_by" value="developer" />
                <div class="two-col">
                  <Field label="Company / developer name" name="company" required autocomplete="organization" />
                  <Field label="Contact person" name="name" required autocomplete="name" />
                  <Field label="Email" name="email" type="email" required autocomplete="email" />
                  <Field label="Phone or WhatsApp" name="phone" type="tel" required autocomplete="tel" />
                  <Field label="Project name" name="project" required />
                  <label class="field">
                    <span>Project stage</span>
                    <select name="stage"><option>Off-plan</option><option>Under construction</option><option>Ready</option></select>
                  </label>
                  <label class="field">
                    <span>Country</span>
                    <select name="country">{countries.map((c) => <option>{c.name}</option>)}</select>
                  </label>
                  <Field label="City or area" name="city" />
                  <label class="field">
                    <span>Category</span>
                    <select name="type"><option>Residential</option><option>Commercial</option><option>Mixed use</option></select>
                  </label>
                  <Field label="Number of units" name="units" type="number" />
                  <Field label="Prices from (USD, optional)" name="price" type="number" />
                  <Field label="Expected handover" name="handover" placeholder="e.g. Q4 2027" />
                </div>
                <label class="field">
                  <span>About the project</span>
                  <textarea name="message" rows={5} placeholder="Unit types, sizes, payment plan, amenities, website or brochure link"></textarea>
                </label>
                <Honeypot />
                <button class="btn btn-primary" type="submit">Send project details</button>
              </form>
            ) : (
              <form method="post" action="/list-your-property">
                <input type="hidden" name="listed_by" value="owner" />
                <div class="two-col">
                  <Field label="Your name" name="name" required autocomplete="name" />
                  <Field label="Email" name="email" type="email" required autocomplete="email" />
                  <Field label="Phone or WhatsApp" name="phone" type="tel" required autocomplete="tel" />
                  <label class="field">
                    <span>I want to</span>
                    <select name="purpose"><option value="sell">Sell</option><option value="rent">Rent it out</option></select>
                  </label>
                  <label class="field">
                    <span>Country</span>
                    <select name="country">{countries.map((c) => <option>{c.name}</option>)}</select>
                  </label>
                  <Field label="City or area" name="city" />
                  <Field label="Property type" name="type" placeholder="Apartment, villa, office..." />
                  <Field label="Asking price (USD, optional)" name="price" type="number" />
                </div>
                <label class="field">
                  <span>Tell us about it</span>
                  <textarea name="message" rows={5} placeholder="Size, bedrooms, condition, anything we should know"></textarea>
                </label>
                <Honeypot />
                <button class="btn btn-primary" type="submit">Request a valuation</button>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

export function NotFoundPage() {
  return (
    <section class="page-hero not-found">
      <div class="wrap">
        <p class="eyebrow">404</p>
        <h1>This page has moved or never existed</h1>
        <p class="lede">The listing may have been sold or rented. Have a look at what is available now.</p>
        <p><a class="btn btn-primary" href="/properties">Browse properties</a></p>
      </div>
    </section>
  );
}
