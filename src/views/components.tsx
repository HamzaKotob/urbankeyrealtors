import type { City, Country, Property, Settings } from '../lib/types';
import { PROPERTY_TYPES } from '../lib/types';
import type { PropertyFilters } from '../lib/db';
import { imageUrl, locationLabel, priceLabel, statusLabel } from '../lib/format';
import { createContext, useContext } from 'hono/jsx';
import type { Me } from '../lib/users';

/** The signed-in visitor, provided by Layout so cards can show saved properties. */
export const MeContext = createContext<Me | null>(null);

const HEART = 'M12 20.5s-7.5-4.6-9.3-9.3C1.5 8 3.6 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.5 0 5.6 3.5 4.4 6.7-1.8 4.7-9.3 9.3-9.3 9.3Z';

/** Heart toggle. Works as a plain form post, and site.js upgrades it to save without reloading. */
export function SaveButton({ p, variant = 'card' }: { p: Property; variant?: 'card' | 'detail' }) {
  const me = useContext(MeContext);
  const saved = !!me?.saved.has(p.id);
  const label = saved ? 'Remove from wishlist' : 'Save to wishlist';
  return (
    <form method="post" action={`/wishlist/${p.id}`} class={`save save-${variant}`} data-save>
      <input type="hidden" name="op" value={saved ? 'remove' : 'add'} />
      <button type="submit" class={saved ? 'is-saved' : undefined} aria-pressed={saved ? 'true' : 'false'} aria-label={variant === 'card' ? `${label}: ${p.title}` : undefined} title={label}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={HEART} /></svg>
        {variant === 'detail' && <span data-save-label>{saved ? 'Saved' : 'Save'}</span>}
      </button>
    </form>
  );
}

export function PropertyCard({ p, s, select }: { p: Property; s: Settings; select?: string }) {
  const specs = [
    p.bedrooms != null && p.category === 'residential' ? `${p.bedrooms} bed` : null,
    p.bathrooms != null ? `${p.bathrooms} bath` : null,
    p.size_m2 ? `${p.size_m2.toLocaleString('en-US')} m²` : null,
    p.type,
  ].filter(Boolean);
  return (
    <article class="card">
      <a href={`/property/${p.slug}`} class="card-link">
        <div class="card-media">
          <img src={imageUrl(p.cover_image)} alt={p.title} loading="lazy" />
          <span class={`tag tag-${p.purpose === 'rent' ? 'rent' : p.status}`}>{statusLabel(p)}</span>
        </div>
        <div class="card-body">
          <p class="card-price">{priceLabel(p, s)}</p>
          <h3 class="card-title">{p.title}</h3>
          <p class="card-loc">{locationLabel(p)}</p>
          <p class="card-specs">{specs.join(' · ')}</p>
        </div>
      </a>
      <SaveButton p={p} />
      {select && (
        <label class="card-pick">
          <input type="checkbox" name="pick" value={String(p.id)} form={select} checked />
          <span>Include in my message</span>
        </label>
      )}
    </article>
  );
}

export function SearchPanel({ f, countries, cities, compact = false }: { f: PropertyFilters; countries: Country[]; cities: City[]; compact?: boolean }) {
  const countryId = countries.find((c) => c.slug === f.country)?.id;
  const term = f.term || f.status || f.rent_term || '';
  return (
    <form class={`search ${compact ? 'search-compact' : ''}`} action="/properties" method="get" data-search>
      <div class="seg" role="radiogroup" aria-label="I want to">
        <label><input type="radio" name="purpose" value="" checked={!f.purpose} /><span>All</span></label>
        <label><input type="radio" name="purpose" value="sale" checked={f.purpose === 'sale'} /><span>Buy</span></label>
        <label><input type="radio" name="purpose" value="rent" checked={f.purpose === 'rent'} /><span>Rent</span></label>
      </div>
      <div class="search-grid">
        <label class="field">
          <span>Country</span>
          <select name="country" data-country>
            <option value="">All countries</option>
            {countries.map((c) => <option value={c.slug} data-id={c.id} selected={f.country === c.slug}>{c.name}</option>)}
          </select>
        </label>
        <label class="field">
          <span>City</span>
          <select name="city" data-city>
            <option value="">Any city</option>
            {countries.map((co) => (
              <optgroup label={co.name} data-country={co.id} hidden={countryId != null && co.id !== countryId}>
                {cities.filter((c) => c.country_id === co.id).map((c) => (
                  <option value={String(c.id)} data-country={c.country_id} selected={f.city === String(c.id)} hidden={countryId != null && c.country_id !== countryId}>{c.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label class="field">
          <span>Property type</span>
          <select name="type">
            <option value="">Any type</option>
            {PROPERTY_TYPES.map((t) => <option selected={f.type === t}>{t}</option>)}
          </select>
        </label>
        <label class="field">
          <span>Bedrooms</span>
          <select name="beds">
            <option value="">Any</option>
            {[1, 2, 3, 4, 5].map((n) => <option value={String(n)} selected={f.beds === String(n)}>{n}+</option>)}
          </select>
        </label>
        <label class="field">
          <span>Status / term</span>
          <select name="term">
            <option value="">Any</option>
            <option value="ready" selected={term === 'ready'}>Ready</option>
            <option value="offplan" selected={term === 'offplan'}>Off-plan</option>
            <option value="monthly" selected={term === 'monthly'}>Monthly rent</option>
            <option value="yearly" selected={term === 'yearly'}>Yearly rent</option>
          </select>
        </label>
        <label class="field">
          <span>Category</span>
          <select name="category">
            <option value="">Residential or commercial</option>
            <option value="residential" selected={f.category === 'residential'}>Residential</option>
            <option value="commercial" selected={f.category === 'commercial'}>Commercial</option>
          </select>
        </label>
        <label class="field">
          <span>Min price (USD)</span>
          <input type="number" name="min" min="0" step="1000" inputmode="numeric" placeholder="No min" value={f.min || ''} />
        </label>
        <label class="field">
          <span>Max price (USD)</span>
          <input type="number" name="max" min="0" step="1000" inputmode="numeric" placeholder="No max" value={f.max || ''} />
        </label>
      </div>
      <button class="btn btn-primary search-btn" type="submit">Search properties</button>
    </form>
  );
}

export function Field({ label, name, type = 'text', required = false, value = '', placeholder = '', autocomplete }: { label: string; name: string; type?: string; required?: boolean; value?: string; placeholder?: string; autocomplete?: string }) {
  return (
    <label class="field">
      <span>{label}{required && <em aria-hidden="true"> *</em>}</span>
      <input type={type} name={name} required={required} value={value} placeholder={placeholder} autocomplete={autocomplete} />
    </label>
  );
}

export function Honeypot() {
  return (
    <div class="hp" aria-hidden="true">
      <label>Leave this empty<input type="text" name="website" tabindex={-1} autocomplete="off" /></label>
    </div>
  );
}
