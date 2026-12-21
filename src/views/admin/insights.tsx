import type { Country, Insight } from '../../lib/types';
import { INSIGHT_CATEGORIES } from '../../lib/types';
import { imageUrl } from '../../lib/format';

export function InsightsAdminList({ items }: { items: Insight[] }) {
  return (
    <>
      <header class="page-head">
        <div><h1>Market insight</h1><p class="muted">Articles shown in the Market insight section of the home page and at /market-insights. The section stays hidden on the home page until you publish one.</p></div>
        <a class="b b-primary" href="/admin/insights/new">Add insight</a>
      </header>
      <div class="inq-list">
        {items.length === 0 && <div class="card pad muted">No insights yet. Use “Add insight” to write the first one.</div>}
        {items.map((i) => (
          <div class="card insight-row">
            {i.image ? <img src={imageUrl(i.image)} alt="" /> : <span class="insight-thumb-empty" />}
            <div>
              <a href={`/admin/insights/${i.id}`}><strong>{i.title}</strong></a>
              <div class="muted small">{[i.category, i.country, i.published_at].filter(Boolean).join(' · ')}{!i.published && <b class="pill pill-muted"> hidden</b>}</div>
            </div>
            <div class="inq-actions">
              {i.published ? <a class="b" href={`/market-insights/${i.slug}`} target="_blank" rel="noopener">View</a> : null}
              <a class="b" href={`/admin/insights/${i.id}`}>Edit</a>
              <form method="post" action={`/admin/insights/${i.id}/delete`} data-confirm="Delete this insight permanently?"><button class="b b-danger">Delete</button></form>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function InsightForm({ i, countries }: { i?: Insight; countries: Country[] }) {
  const v = (k: keyof Insight) => (i ? String(i[k] ?? '') : '');
  return (
    <>
      <header class="page-head">
        <div><h1>{i ? 'Edit insight' : 'Add insight'}</h1><p class="muted"><a href="/admin/insights">← All insights</a></p></div>
        {i && i.published ? <a class="b" href={`/market-insights/${i.slug}`} target="_blank" rel="noopener">View on website ↗</a> : null}
      </header>
      <form method="post" action={i ? `/admin/insights/${i.id}` : '/admin/insights/new'} enctype="multipart/form-data" class="card pad">
        <label class="f"><span>Title *</span><input name="title" value={v('title')} required maxlength={200} /></label>
        <div class="row3">
          <label class="f"><span>Topic</span>
            <input name="category" value={v('category')} list="insight-cats" placeholder="Market report" />
            <datalist id="insight-cats">{INSIGHT_CATEGORIES.map((c) => <option value={c} />)}</datalist>
          </label>
          <label class="f"><span>Country</span>
            <select name="country">
              <option value="">All markets</option>
              {countries.map((c) => <option selected={v('country') === c.name}>{c.name}</option>)}
            </select>
          </label>
          <label class="f"><span>Date</span><input type="date" name="published_at" value={v('published_at').slice(0, 10) || new Date().toISOString().slice(0, 10)} /></label>
        </div>
        <label class="f"><span>Short summary</span><textarea name="excerpt" rows={2} maxlength={400}>{v('excerpt')}</textarea><small>One or two sentences shown on the card.</small></label>
        <label class="f"><span>Article</span><textarea name="body" rows={14}>{v('body')}</textarea><small>Leave an empty line between paragraphs. Start a line with “## ” to make it a heading.</small></label>
        <div class="row3">
          {i?.image && <div class="f"><span>Current image</span><img src={imageUrl(i.image)} alt="" style="max-width:220px;border-radius:8px" /><label class="small"><input type="checkbox" name="remove_image" value="1" /> Remove image</label></div>}
          <label class="f"><span>{i?.image ? 'Replace image' : 'Cover image'}</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" /><small>Wide photo or chart, about 1600 px across.</small></label>
          <label class="f"><span>Web address</span><input name="slug" value={v('slug')} placeholder="made from the title" pattern="[a-z0-9\-]*" /></label>
        </div>
        <label class="f check"><input type="checkbox" name="published" value="1" checked={i ? !!i.published : true} /> <span>Show on the website</span></label>
        <button class="b b-primary" type="submit">{i ? 'Save changes' : 'Publish insight'}</button>
      </form>
    </>
  );
}
