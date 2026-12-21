import type { Insight } from '../lib/types';
import { imageUrl } from '../lib/format';

const fmt = (d: string) => {
  const t = new Date(`${d.slice(0, 10)}T00:00:00Z`);
  return isNaN(t.getTime()) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

export function InsightCard({ i }: { i: Insight }) {
  return (
    <article class="insight-card">
      <a href={`/market-insights/${i.slug}`} class="insight-link">
        <div class="insight-media">
          {i.image ? <img src={imageUrl(i.image)} alt="" loading="lazy" /> : <span class="insight-noimg" aria-hidden="true">{i.category || 'Insight'}</span>}
        </div>
        <div class="insight-body">
          <p class="insight-meta">{[i.category, i.country].filter(Boolean).join(' · ')}{(i.category || i.country) && <span aria-hidden="true"> · </span>}<time datetime={i.published_at}>{fmt(i.published_at)}</time></p>
          <h3>{i.title}</h3>
          {i.excerpt && <p class="insight-excerpt">{i.excerpt}</p>}
          <span class="link-arrow">Read more</span>
        </div>
      </a>
    </article>
  );
}

/** Home-page block. Renders nothing until at least one insight is published. */
export function InsightsSection({ items }: { items: Insight[] }) {
  if (!items.length) return null;
  return (
    <section class="section section-tint insights-section">
      <div class="wrap">
        <div class="section-head">
          <div>
            <p class="eyebrow">Market insight</p>
            <h2>What is moving in our markets</h2>
          </div>
          <a href="/market-insights" class="link-arrow">All insights</a>
        </div>
        <div class="insight-grid">{items.map((i) => <InsightCard i={i} />)}</div>
      </div>
    </section>
  );
}

export function InsightsPage({ items, categories, category }: { items: Insight[]; categories: string[]; category: string }) {
  return (
    <>
      <section class="page-hero">
        <div class="wrap">
          <p class="eyebrow">Market insight</p>
          <h1>Market insight</h1>
          <p class="lede">Reports, price trends and area guides for Lebanon, Cyprus and the UAE, from the people who sell there every day.</p>
        </div>
      </section>
      <section class="section section-tight">
        <div class="wrap">
          {categories.length > 1 && (
            <nav class="insight-filter" aria-label="Filter by topic">
              <a href="/market-insights" class={category ? '' : 'on'}>All</a>
              {categories.map((c) => <a href={`/market-insights?topic=${encodeURIComponent(c)}`} class={category === c ? 'on' : ''}>{c}</a>)}
            </nav>
          )}
          {items.length ? (
            <div class="insight-grid">{items.map((i) => <InsightCard i={i} />)}</div>
          ) : (
            <div class="empty-state">
              <h2>Insights are on the way</h2>
              <p>Our first market reports will be published here soon. In the meantime, an advisor can talk you through prices and demand in any area.</p>
              <a class="btn btn-primary" href="/contact">Ask an advisor</a>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export function InsightPage({ i, more }: { i: Insight; more: Insight[] }) {
  const paras = i.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <>
      <article class="insight-article">
        <header class="page-hero">
          <div class="wrap narrow">
            <p class="eyebrow"><a href="/market-insights">Market insight</a>{i.category && <> · {i.category}</>}</p>
            <h1>{i.title}</h1>
            <p class="insight-meta">{i.country && <>{i.country} · </>}<time datetime={i.published_at}>{fmt(i.published_at)}</time></p>
          </div>
        </header>
        {i.image && <div class="wrap narrow"><img class="insight-cover" src={imageUrl(i.image)} alt="" /></div>}
        <div class="wrap narrow insight-text">
          {i.excerpt && <p class="lede">{i.excerpt}</p>}
          {paras.map((p) => (/^#{1,3}\s/.test(p) ? <h2>{p.replace(/^#{1,3}\s+/, '')}</h2> : <p>{p.split('\n').flatMap((line, n) => (n ? [<br />, line] : [line]))}</p>))}
        </div>
      </article>
      {more.length > 0 && (
        <section class="section section-tint">
          <div class="wrap">
            <div class="section-head"><h2>More market insight</h2><a href="/market-insights" class="link-arrow">All insights</a></div>
            <div class="insight-grid">{more.map((m) => <InsightCard i={m} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}
