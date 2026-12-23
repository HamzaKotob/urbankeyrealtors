import type { City, Country, Faq, Inquiry, Property, Service, Settings } from '../../lib/types';
import { PROPERTY_TYPES } from '../../lib/types';
import { imageUrl, priceLabel, refLabel, statusLabel } from '../../lib/format';

const fmtDate = (d: string) => new Date(d.replace(' ', 'T') + 'Z').toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function Overview({ s, stats, inquiries, recent }: { s: Settings; stats: Record<string, number>; inquiries: Inquiry[]; recent: Property[] }) {
  const tiles = [
    ['Published listings', stats.published, '/admin/properties'],
    ['For sale', stats.sale, '/admin/properties?purpose=sale'],
    ['For rent', stats.rent, '/admin/properties?purpose=rent'],
    ['New enquiries', stats.newInq, '/admin/inquiries'],
  ] as const;
  return (
    <>
      <header class="page-head">
        <div><h1>Overview</h1><p class="muted">Welcome back. Here is what is happening on the site.</p></div>
        <a class="b b-primary" href="/admin/properties/new">+ Add property</a>
      </header>
      <div class="tiles">
        {tiles.map(([label, n, href]) => (
          <a class="tile" href={href}><span>{label}</span><strong>{n}</strong></a>
        ))}
      </div>
      <div class="cols">
        <section class="card">
          <div class="card-head"><h2>Latest enquiries</h2><a href="/admin/inquiries">All enquiries</a></div>
          {inquiries.length === 0 ? <p class="muted pad">No enquiries yet.</p> : (
            <ul class="list">
              {inquiries.map((i) => (
                <li>
                  <a href={`/admin/inquiries#inq-${i.id}`}>
                    <span><strong>{i.name}</strong>{i.status === 'new' && <b class="pill">new</b>}</span>
                    <span class="muted small">{kindLabel(i.kind)}{i.property_title ? ` · ${i.property_title}` : ''}</span>
                  </a>
                  <span class="muted small">{fmtDate(i.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section class="card">
          <div class="card-head"><h2>Recently updated listings</h2><a href="/admin/properties">All listings</a></div>
          <ul class="list">
            {recent.map((p) => (
              <li>
                <a href={`/admin/properties/${p.id}`} class="row-thumb">
                  <img src={imageUrl(p.cover_image)} alt="" />
                  <span><strong>{p.title}</strong><span class="muted small">{priceLabel(p, s)}</span></span>
                </a>
                {!p.published && <b class="pill pill-muted">draft</b>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

const kindLabel = (k: string) => (k === 'property' ? 'Property enquiry' : k === 'listing' ? 'List your property' : 'Contact form');

export type AdminFilters = { q: string; purpose: string; term: string; category: string; type: string; country: string; city: string; visible: string };

export function PropertiesList({ s, items, f, countries, cities }: { s: Settings; items: Property[]; f: AdminFilters; countries: Country[]; cities: City[] }) {
  const countryId = countries.find((c) => c.slug === f.country)?.id;
  const filtered = Object.values(f).some(Boolean);
  return (
    <>
      <header class="page-head">
        <div><h1>Properties</h1><p class="muted">{items.length} shown{filtered && <> · <a href="/admin/properties">Clear filters</a></>}</p></div>
        <div class="head-actions">
          <a class="b" href="/admin/properties/import">Import / export</a>
          <a class="b" href="/admin/photos">Bulk photos</a>
          <a class="b b-primary" href="/admin/properties/new">+ Add property</a>
        </div>
      </header>
      <form class="filters card pad" method="get" data-filters>
        <input type="search" name="q" value={f.q} placeholder="Search by title, ref, area or city" class="filters-q" />
        <select name="purpose" data-autosubmit>
          <option value="">Sale and rent</option>
          <option value="sale" selected={f.purpose === 'sale'}>For sale</option>
          <option value="rent" selected={f.purpose === 'rent'}>For rent</option>
        </select>
        <select name="term" data-autosubmit>
          <option value="">Any status / term</option>
          <option value="ready" selected={f.term === 'ready'}>Ready</option>
          <option value="offplan" selected={f.term === 'offplan'}>Off-plan</option>
          <option value="monthly" selected={f.term === 'monthly'}>Monthly rent</option>
          <option value="yearly" selected={f.term === 'yearly'}>Yearly rent</option>
        </select>
        <select name="category" data-autosubmit>
          <option value="">Any category</option>
          <option value="residential" selected={f.category === 'residential'}>Residential</option>
          <option value="commercial" selected={f.category === 'commercial'}>Commercial</option>
        </select>
        <select name="type" data-autosubmit>
          <option value="">Any type</option>
          {PROPERTY_TYPES.map((t) => <option selected={f.type === t}>{t}</option>)}
        </select>
        <select name="country" data-autosubmit>
          <option value="">Any country</option>
          {countries.map((c) => <option value={c.slug} selected={f.country === c.slug}>{c.name}</option>)}
        </select>
        <select name="city" data-autosubmit>
          <option value="">Any city</option>
          {cities.filter((c) => !countryId || c.country_id === countryId).map((c) => <option value={String(c.id)} selected={f.city === String(c.id)}>{c.name}</option>)}
        </select>
        <select name="visible" data-autosubmit>
          <option value="">Visible and hidden</option>
          <option value="1" selected={f.visible === '1'}>Visible only</option>
          <option value="0" selected={f.visible === '0'}>Hidden only</option>
        </select>
        <button class="b" type="submit">Filter</button>
      </form>

      <form method="post" action="/admin/properties/bulk" id="bulk-form" data-bulk>
        <div class="bulk-bar" data-bulk-bar hidden>
          <strong data-bulk-count>0 selected</strong>
          <select name="action" aria-label="Action for selected properties">
            <option value="delete">Delete</option>
            <option value="hide">Hide from website</option>
            <option value="show">Show on website</option>
            <option value="feature">Feature on home page</option>
            <option value="unfeature">Remove from home page</option>
          </select>
          <button class="b b-danger" type="submit" data-bulk-apply>Apply</button>
          <button class="linkish-dark" type="button" data-bulk-clear>Clear selection</button>
        </div>
      </form>
      <div class="card">
        <table class="table">
          <thead><tr>
            <th class="chk"><input type="checkbox" data-select-all aria-label="Select all shown" /></th>
            <th></th><th>Ref</th><th>Listing</th><th>Price</th><th>Location</th><th>Featured</th><th>Visible</th><th></th>
          </tr></thead>
          <tbody>
            {items.map((p) => (
              <tr data-row>
                <td class="chk"><input type="checkbox" name="ids" value={String(p.id)} form="bulk-form" data-select aria-label={`Select ${p.title}`} /></td>
                <td><img class="thumb" src={imageUrl(p.cover_image)} alt="" /></td>
                <td class="small muted">{refLabel(p)}</td>
                <td><a href={`/admin/properties/${p.id}`}><strong>{p.title}</strong></a><div class="muted small">{statusLabel(p)} · {p.type}</div></td>
                <td>{priceLabel(p, s)}</td>
                <td class="small">{[p.city_name, p.country_name].filter(Boolean).join(', ')}</td>
                <td>
                  <form method="post" action={`/admin/properties/${p.id}/toggle`}><input type="hidden" name="field" value="featured" />
                    <button class={`switch ${p.featured ? 'on' : ''}`} aria-label="Toggle featured" aria-pressed={p.featured ? 'true' : 'false'}><i></i></button>
                  </form>
                </td>
                <td>
                  <form method="post" action={`/admin/properties/${p.id}/toggle`}><input type="hidden" name="field" value="published" />
                    <button class={`switch ${p.published ? 'on' : ''}`} aria-label="Toggle visible on site" aria-pressed={p.published ? 'true' : 'false'}><i></i></button>
                  </form>
                </td>
                <td class="actions">
                  <a href={`/property/${p.slug}`} target="_blank" rel="noopener">View</a>
                  <a href={`/admin/properties/${p.id}`}>Edit</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <p class="muted pad">No properties match.</p>}
      </div>
    </>
  );
}

export function PropertyForm({ p, images, countries, cities, error }: { p?: Property; images: { id: number; src: string; sort: number }[]; countries: Country[]; cities: City[]; error?: string }) {
  const v = p ?? ({ purpose: 'sale', status: 'ready', category: 'residential', published: 1, featured: 0 } as Partial<Property>);
  const action = p ? `/admin/properties/${p.id}` : '/admin/properties';
  return (
    <>
      <header class="page-head">
        <div><a href="/admin/properties" class="muted small">← Properties</a><h1>{p ? 'Edit property' : 'New property'}</h1></div>
        {p && <a class="b" href={`/property/${p.slug}`} target="_blank" rel="noopener">View on site ↗</a>}
      </header>
      {error && <p class="alert">{error}</p>}
      <form method="post" action={action} enctype="multipart/form-data" class="form-grid" id="property-form">
        <section class="card pad">
          <h2>Basics</h2>
          <div class="row3">
            <label class="f" style="grid-column: span 2"><span>Title</span><input name="title" required value={v.title || ''} maxlength={140} /></label>
            <label class="f"><span>Reference</span><input name="ref_code" value={v.ref_code || ''} maxlength={40} placeholder={p ? `#${String(p.id).padStart(4, '0')}` : 'e.g. UK-1042'} /><small>Your own code. Leave empty to use the number.</small></label>
          </div>
          {p && <label class="f f-wide"><span>Web address</span><div class="prefix"><em>/property/</em><input name="slug" value={p.slug} pattern="[a-z0-9\-]+" /></div></label>}
          <div class="row3">
            <label class="f"><span>Listing for</span>
              <select name="purpose" data-purpose>
                <option value="sale" selected={v.purpose === 'sale'}>Sale</option>
                <option value="rent" selected={v.purpose === 'rent'}>Rent</option>
              </select>
            </label>
            <label class="f" data-show-sale><span>Status</span>
              <select name="status">
                <option value="ready" selected={v.status === 'ready'}>Ready</option>
                <option value="offplan" selected={v.status === 'offplan'}>Off-plan</option>
              </select>
            </label>
            <label class="f" data-show-rent><span>Rent period</span>
              <select name="rent_term">
                <option value="monthly" selected={v.rent_term === 'monthly'}>Monthly</option>
                <option value="yearly" selected={v.rent_term === 'yearly'}>Yearly</option>
              </select>
            </label>
            <label class="f"><span>Price (USD)</span><input type="number" name="price" min="0" required value={v.price != null ? String(v.price) : ''} /></label>
          </div>
          <div class="row3">
            <label class="f"><span>Category</span>
              <select name="category">
                <option value="residential" selected={v.category === 'residential'}>Residential</option>
                <option value="commercial" selected={v.category === 'commercial'}>Commercial</option>
              </select>
            </label>
            <label class="f"><span>Type</span>
              <select name="type">{PROPERTY_TYPES.map((t) => <option selected={v.type === t}>{t}</option>)}</select>
            </label>
            <label class="f"><span>Bedrooms</span><input type="number" name="bedrooms" min="0" value={v.bedrooms != null ? String(v.bedrooms) : ''} /></label>
            <label class="f"><span>Bathrooms</span><input type="number" name="bathrooms" min="0" value={v.bathrooms != null ? String(v.bathrooms) : ''} /></label>
            <label class="f"><span>Floor area (m²)</span><input type="number" name="size_m2" min="0" value={v.size_m2 != null ? String(v.size_m2) : ''} /></label>
          </div>
          <div class="row3">
            <label class="f"><span>Country</span>
              <select name="country_id" data-country>
                <option value="">Choose</option>
                {countries.map((c) => <option value={String(c.id)} selected={v.country_id === c.id}>{c.name}</option>)}
              </select>
            </label>
            <label class="f"><span>City</span>
              <select name="city_id" data-city>
                <option value="">Choose</option>
                {countries.map((co) => (
                  <optgroup label={co.name} data-country={co.id}>
                    {cities.filter((c) => c.country_id === co.id).map((c) => <option value={String(c.id)} data-country={c.country_id} selected={v.city_id === c.id}>{c.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label class="f"><span>Neighbourhood</span><input name="neighborhood" value={v.neighborhood || ''} /></label>
          </div>
          <label class="f f-wide"><span>Description</span><textarea name="description" rows={8}>{v.description || ''}</textarea><small>Leave a blank line between paragraphs.</small></label>
          <label class="f f-wide"><span>Features</span><textarea name="features" rows={5}>{v.features || ''}</textarea><small>One feature per line, e.g. "Sea view".</small></label>
        </section>

        <section class="card pad">
          <h2>Photos</h2>
          {images.length > 0 && (
            <div class="img-grid">
              {images.map((img) => (
                <div class={`img-item ${img.src === v.cover_image ? 'is-cover' : ''}`}>
                  <img src={imageUrl(img.src)} alt="" />
                  <div class="img-tools">
                    <label class="small"><input type="radio" name="cover" value={img.src} checked={img.src === v.cover_image} /> Cover</label>
                    <label class="small">Order <input type="number" name={`sort_${img.id}`} value={String(img.sort)} class="mini" /></label>
                    <label class="small danger"><input type="checkbox" name="delete_image" value={String(img.id)} /> Remove</label>
                  </div>
                </div>
              ))}
            </div>
          )}
          <label class="f f-wide drop">
            <span>Upload photos</span>
            <input type="file" name="photos" accept="image/jpeg,image/png,image/webp,image/avif" multiple data-preview />
            <small>JPG, PNG or WebP, resized automatically. The first photo becomes the cover if none is set.</small>
            <div class="preview" data-preview-out></div>
          </label>
          <label class="f f-wide"><span>Or add photo links (one per line)</span><textarea name="image_urls" rows={2} placeholder="https://..."></textarea></label>
        </section>

        <section class="card pad side-card">
          <h2>Visibility</h2>
          <label class="check"><input type="checkbox" name="published" value="1" checked={!!v.published} /> Visible on the website</label>
          <label class="check"><input type="checkbox" name="featured" value="1" checked={!!v.featured} /> Feature on the home page</label>
          <button class="b b-primary b-block" type="submit">{p ? 'Save changes' : 'Create property'}</button>
        </section>
      </form>
      {p && (
        <form method="post" action={`/admin/properties/${p.id}/delete`} class="danger-zone" data-confirm="Delete this property and its photos? This cannot be undone.">
          <button class="b b-danger" type="submit">Delete property</button>
        </form>
      )}
    </>
  );
}

export function InquiriesPage({ items, status, counts }: { items: Inquiry[]; status: string; counts: Record<string, number> }) {
  const tabs = [['', 'Inbox'], ['new', 'New'], ['read', 'Read'], ['archived', 'Archived'], ['all', 'All']];
  return (
    <>
      <header class="page-head"><div><h1>Enquiries</h1><p class="muted">Messages from the contact form, property pages and owners who want to list.</p></div></header>
      <nav class="tabs">
        {tabs.map(([k, label]) => (
          <a href={`/admin/inquiries${k ? `?status=${k}` : ''}`} class={status === k ? 'active' : ''}>{label}{counts[k || 'inbox'] != null && <span class="muted"> {counts[k || 'inbox']}</span>}</a>
        ))}
      </nav>
      {items.length > 0 && (
        <form id="inq-bulk" class="inq-bulk card" method="post" action="/admin/inquiries/bulk">
          <input type="hidden" name="status" value={status} />
          <label class="inq-check"><input type="checkbox" data-inq-all /> <span>Select all</span></label>
          <span class="muted small" data-inq-count>0 selected</span>
          <span class="spacer" />
          <button class="b b-danger" name="action" value="selected" data-confirm-btn="Delete the selected enquiries permanently?" data-inq-del disabled>Delete selected</button>
          <button class="b b-danger" name="action" value="all" data-confirm-btn={`Delete all ${counts[status || 'inbox'] ?? items.length} enquiries in this tab permanently? This cannot be undone.`}>Delete all in this tab</button>
        </form>
      )}
      <div class="inq-list">
        {items.length === 0 && <div class="card pad muted">Nothing here.</div>}
        {items.map((i) => {
          let meta: Record<string, string> = {};
          try { meta = JSON.parse(i.meta || '{}'); } catch { /* ignore */ }
          const phoneDigits = i.phone.replace(/[^\d]/g, '');
          return (
            <div class="inq-row">
            <input type="checkbox" name="id" value={String(i.id)} form="inq-bulk" class="inq-pick" aria-label={`Select enquiry from ${i.name}`} />
            <details class={`card inq ${i.status === 'new' ? 'inq-new' : ''}`} id={`inq-${i.id}`} data-inq={String(i.id)} data-status={i.status}>
              <summary>
                <span class="inq-who"><strong>{i.name}</strong>{i.status === 'new' && <b class="pill">new</b>}</span>
                <span class="inq-what">{kindLabel(i.kind)}{i.property_title ? ` · ${i.property_title}` : i.subject ? ` · ${i.subject}` : ''}</span>
                <span class="muted small">{fmtDate(i.created_at)}</span>
              </summary>
              <div class="inq-body">
                <dl class="kv">
                  {i.email && <><dt>Email</dt><dd><a href={`mailto:${i.email}`}>{i.email}</a></dd></>}
                  {i.phone && <><dt>Phone</dt><dd><a href={`tel:${i.phone}`}>{i.phone}</a></dd></>}
                  {i.property_slug && <><dt>Property</dt><dd><a href={`/property/${i.property_slug}`} target="_blank" rel="noopener">{i.property_title}</a></dd></>}
                  {Object.entries(meta).filter(([, val]) => val).map(([k, val]) => <><dt>{k.replace(/_/g, ' ')}</dt><dd>{val}</dd></>)}
                </dl>
                {i.message && <p class="msg">{i.message}</p>}
                <div class="inq-actions">
                  {i.email && <a class="b" href={`mailto:${i.email}?subject=${encodeURIComponent(`Re: ${i.property_title || i.subject || 'your enquiry'}`)}`}>Reply by email</a>}
                  {phoneDigits && <a class="b" href={`https://wa.me/${phoneDigits}`} target="_blank" rel="noopener">WhatsApp</a>}
                  {i.status !== 'read' && <form method="post" action={`/admin/inquiries/${i.id}/status`}><input type="hidden" name="status" value="read" /><button class="b">Mark read</button></form>}
                  {i.status !== 'new' && <form method="post" action={`/admin/inquiries/${i.id}/status`}><input type="hidden" name="status" value="new" /><button class="b">Mark unread</button></form>}
                  {i.status !== 'archived' && <form method="post" action={`/admin/inquiries/${i.id}/status`}><input type="hidden" name="status" value="archived" /><button class="b">Archive</button></form>}
                  <form method="post" action={`/admin/inquiries/${i.id}/delete`} data-confirm="Delete this enquiry permanently?"><button class="b b-danger">Delete</button></form>
                </div>
              </div>
            </details>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function LocationsPage({ countries, cities, counts }: { countries: Country[]; cities: City[]; counts: Record<number, number> }) {
  return (
    <>
      <header class="page-head"><div><h1>Locations</h1><p class="muted">Countries get their own page on the site (for example /{countries[0]?.slug || 'lebanon'}). Cities appear in the search filters.</p></div></header>
      {countries.map((c) => (
        <section class="card pad loc">
          <form method="post" action={`/admin/locations/country/${c.id}`} enctype="multipart/form-data" class="loc-form">
            <img src={imageUrl(c.image)} alt="" class="loc-img" />
            <div class="row3">
              <label class="f"><span>Name</span><input name="name" value={c.name} required /></label>
              <label class="f"><span>Web address</span><div class="prefix"><em>/</em><input name="slug" value={c.slug} required pattern="[a-z0-9\-]+" /></div></label>
              <label class="f"><span>Order</span><input type="number" name="sort" value={String(c.sort)} /></label>
            </div>
            <label class="f f-wide"><span>Short description</span><input name="blurb" value={c.blurb} /></label>
            <div class="row3">
              <label class="f"><span>Image link</span><input name="image" value={c.image} /></label>
              <label class="f"><span>Or upload image</span><input type="file" name="photo" accept="image/*" /></label>
            </div>
            <div class="loc-actions">
              <button class="b b-primary" type="submit">Save {c.name}</button>
              <span class="muted small">{counts[c.id] || 0} listings</span>
            </div>
          </form>
          <div class="cities">
            <h3>Cities</h3>
            <div class="chips">
              {cities.filter((ci) => ci.country_id === c.id).map((ci) => (
                <form method="post" action={`/admin/locations/city/${ci.id}/delete`} class="chip" data-confirm={`Remove ${ci.name}? Listings in it will keep their country but lose the city.`}>
                  {ci.name} <button aria-label={`Remove ${ci.name}`}>×</button>
                </form>
              ))}
              <form method="post" action="/admin/locations/city" class="chip-add">
                <input type="hidden" name="country_id" value={String(c.id)} />
                <input name="name" placeholder="Add a city" required />
                <button class="b">Add</button>
              </form>
            </div>
          </div>
          <form method="post" action={`/admin/locations/country/${c.id}/delete`} data-confirm={`Delete ${c.name} and all its cities? Listings stay but lose their location.`} class="right">
            <button class="linkish danger small">Delete country</button>
          </form>
        </section>
      ))}
      <section class="card pad">
        <h2>Add a country</h2>
        <form method="post" action="/admin/locations/country" class="row3">
          <label class="f"><span>Name</span><input name="name" required /></label>
          <label class="f"><span>Short description</span><input name="blurb" /></label>
          <div class="f f-end"><button class="b b-primary">Add country</button></div>
        </form>
      </section>
    </>
  );
}

export function ContentPage({ s, services, faqs }: { s: Settings; services: Service[]; faqs: Faq[] }) {
  const T = ({ k, label, rows = 0, hint }: { k: string; label: string; rows?: number; hint?: string }) => (
    <label class="f f-wide"><span>{label}</span>{rows ? <textarea name={k} rows={rows}>{s[k] || ''}</textarea> : <input name={k} value={s[k] || ''} />}{hint && <small>{hint}</small>}</label>
  );
  return (
    <>
      <header class="page-head"><div><h1>Website content</h1><p class="muted">Edit the words on the home page, about page and contact page.</p></div></header>
      <form method="post" action="/admin/settings" class="card pad" enctype="multipart/form-data">
        <input type="hidden" name="_back" value="/admin/content" />
        <h2>Home page</h2>
        <img src={imageUrl(s.hero_image || '/img/hero.jpg')} alt="" class="loc-img" />
        <div class="row3">
          <label class="f"><span>Hero background image link</span><input name="hero_image" value={s.hero_image || ''} placeholder="/img/hero.jpg (default)" /></label>
          <label class="f"><span>Or upload a new hero image</span><input type="file" name="hero_photo" accept="image/jpeg,image/png,image/webp" /><small>Wide photo, at least 1800 px across.</small></label>
        </div>
        <T k="hero_eyebrow" label="Small line above the headline" />
        <T k="hero_title" label="Headline" />
        <T k="hero_subtitle" label="Intro text" rows={3} />
        <h2>"List your property" band</h2>
        <T k="cta_title" label="Title" />
        <T k="cta_body" label="Text" rows={2} />
        <h2>About page</h2>
        <T k="about_title" label="Title" />
        <T k="about_body" label="Body" rows={10} hint='Blank line between paragraphs. Start a paragraph with "## " to make it a heading.' />
        <button class="b b-primary">Save content</button>
      </form>

      <section class="card pad">
        <h2>Services</h2>
        <p class="muted small">Shown on the home page and about page.</p>
        {services.map((sv) => (
          <form method="post" action={`/admin/services/${sv.id}`} class="item-form">
            <div class="row3">
              <label class="f"><span>Title</span><input name="title" value={sv.title} required /></label>
              <label class="f"><span>Order</span><input type="number" name="sort" value={String(sv.sort)} /></label>
            </div>
            <label class="f f-wide"><span>Text</span><textarea name="body" rows={2}>{sv.body}</textarea></label>
            <div class="item-actions"><button class="b">Save</button><button class="b b-danger" formaction={`/admin/services/${sv.id}/delete`} data-confirm-btn="Delete this service?">Delete</button></div>
          </form>
        ))}
        <form method="post" action="/admin/services" class="item-form item-new">
          <h3>Add a service</h3>
          <label class="f f-wide"><span>Title</span><input name="title" required /></label>
          <label class="f f-wide"><span>Text</span><textarea name="body" rows={2} required></textarea></label>
          <button class="b b-primary">Add service</button>
        </form>
      </section>

      <section class="card pad">
        <h2>Frequently asked questions</h2>
        <p class="muted small">Shown on the contact page.</p>
        {faqs.map((f) => (
          <form method="post" action={`/admin/faqs/${f.id}`} class="item-form">
            <div class="row3">
              <label class="f"><span>Question</span><input name="question" value={f.question} required /></label>
              <label class="f"><span>Order</span><input type="number" name="sort" value={String(f.sort)} /></label>
            </div>
            <label class="f f-wide"><span>Answer</span><textarea name="answer" rows={2}>{f.answer}</textarea></label>
            <div class="item-actions"><button class="b">Save</button><button class="b b-danger" formaction={`/admin/faqs/${f.id}/delete`} data-confirm-btn="Delete this question?">Delete</button></div>
          </form>
        ))}
        <form method="post" action="/admin/faqs" class="item-form item-new">
          <h3>Add a question</h3>
          <label class="f f-wide"><span>Question</span><input name="question" required /></label>
          <label class="f f-wide"><span>Answer</span><textarea name="answer" rows={2} required></textarea></label>
          <button class="b b-primary">Add question</button>
        </form>
      </section>
    </>
  );
}

export function SettingsPage({ s }: { s: Settings }) {
  const F = ({ k, label, hint, type = 'text' }: { k: string; label: string; hint?: string; type?: string }) => (
    <label class="f"><span>{label}</span><input type={type} name={k} value={s[k] || ''} />{hint && <small>{hint}</small>}</label>
  );
  return (
    <>
      <header class="page-head"><div><h1>Settings</h1><p class="muted">Business details used across the site.</p></div></header>
      <form method="post" action="/admin/settings" class="card pad">
        <input type="hidden" name="_back" value="/admin/settings" />
        <h2>Brand</h2>
        <div class="row3">
          <F k="site_name" label="Business name" />
          <F k="currency_symbol" label="Currency symbol" hint="Shown before prices, e.g. $ or €" />
        </div>
        <label class="f f-wide"><span>Tagline</span><input name="tagline" value={s.tagline || ''} /><small>Used in the footer and for search engines.</small></label>
        <h2>Google and search engines</h2>
        <label class="f f-wide"><span>Home page title in Google</span><input name="seo_title" value={s.seo_title || ''} maxlength={70} placeholder={`${s.site_name || 'Urban Key Realtors'} | Real estate in Lebanon, Cyprus and the UAE`} /><small>Leave empty to use the suggested title. Up to about 60 characters.</small></label>
        <label class="f f-wide"><span>Home page description in Google</span><textarea name="seo_description" rows={2} maxlength={300} placeholder="Real estate agency in Lebanon, Cyprus and the UAE. Apartments, villas, offices and off-plan projects for sale and rent.">{s.seo_description || ''}</textarea><small>Leave empty to use the suggested text. About 150 characters works best.</small></label>
        <label class="f f-wide"><span>Google Search Console verification code</span><input name="google_site_verification" value={s.google_site_verification || ''} placeholder='Paste the code or the whole <meta name="google-site-verification" …> tag' /><small>Only needed if you verify the site in Search Console with the “HTML tag” method.</small></label>
        <h2>Contact</h2>
        <div class="row3">
          <F k="phone_primary" label="Main phone" />
          <F k="phone_secondary" label="Second phone" />
          <F k="whatsapp" label="WhatsApp number" hint="International format, digits only, e.g. 96170123456" />
          <F k="email" label="Email" type="email" />
          <F k="address" label="Office address" />
          <F k="office_hours" label="Office hours" />
          <F k="listing_notify_email" label="Email for website requests" type="email" hint="Every List your property request, property enquiry, contact message and wishlist “Send to an advisor” is emailed here." />
        </div>
        <h2>Social links</h2>
        <div class="row3">
          <F k="instagram" label="Instagram URL" />
          <F k="facebook" label="Facebook URL" />
          <F k="linkedin" label="LinkedIn URL" />
        </div>
        <button class="b b-primary">Save settings</button>
      </form>
    </>
  );
}

export type Member = { id: number; google: number; name: string; email: string; phone: string; created_at: string; last_login_at: string | null; saved: { slug: string; title: string; ref: string }[] };

export function MembersPage({ items }: { items: Member[] }) {
  return (
    <>
      <header class="page-head"><div><h1>Members</h1><p class="muted">Visitors who created an account on the website, and the properties on their wishlist.</p></div></header>
      <div class="inq-list">
        {items.length === 0 && <div class="card pad muted">No one has signed up yet.</div>}
        {items.map((m) => {
          const phoneDigits = m.phone.replace(/[^\d]/g, '');
          return (
            <details class="card inq">
              <summary>
                <span class="inq-who"><strong>{m.name || m.email}</strong></span>
                <span class="inq-what">{m.saved.length} saved {m.saved.length === 1 ? 'property' : 'properties'}</span>
                <span class="muted small">Joined {fmtDate(m.created_at)}</span>
              </summary>
              <div class="inq-body">
                <dl class="kv">
                  <dt>Email</dt><dd><a href={`mailto:${m.email}`}>{m.email}</a></dd>
                  {m.phone && <><dt>Phone</dt><dd><a href={`tel:${m.phone}`}>{m.phone}</a></dd></>}
                  <dt>Signs in with</dt><dd>{m.google ? 'Google' : 'Email and password'}</dd>
                  {m.last_login_at && <><dt>Last sign-in</dt><dd>{fmtDate(m.last_login_at)}</dd></>}
                </dl>
                {m.saved.length > 0 && (
                  <ul class="msg">
                    {m.saved.map((p) => <li><a href={`/property/${p.slug}`} target="_blank" rel="noopener">{p.title}</a> <span class="muted small">{p.ref}</span></li>)}
                  </ul>
                )}
                <div class="inq-actions">
                  <a class="b" href={`mailto:${m.email}`}>Email</a>
                  {phoneDigits && <a class="b" href={`https://wa.me/${phoneDigits}`} target="_blank" rel="noopener">WhatsApp</a>}
                  <form method="post" action={`/admin/members/${m.id}/delete`} data-confirm="Delete this member and their wishlist permanently?"><button class="b b-danger">Delete</button></form>
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}
