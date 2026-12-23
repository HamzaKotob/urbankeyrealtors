// Filter the city list to the chosen country.
document.querySelectorAll('[data-search]').forEach((form) => {
  const country = form.querySelector('[data-country]');
  const city = form.querySelector('[data-city]');
  if (!country || !city) return;
  const sync = () => {
    const id = country.selectedOptions[0]?.dataset.id;
    for (const o of city.options) {
      if (!o.value) continue;
      const show = !id || o.dataset.country === id;
      o.hidden = !show;
      if (!show && o.selected) city.value = '';
    }
    for (const g of city.querySelectorAll('optgroup')) g.hidden = !!id && g.dataset.country !== id;
  };
  country.addEventListener('change', sync);
  sync();
  // Keep "Buy / Rent" and "Status / term" consistent.
  const term = form.querySelector('select[name=term]');
  const radios = [...form.querySelectorAll('input[name=purpose]')];
  const setPurpose = (v) => { const r = radios.find((x) => x.value === v); if (r) r.checked = true; };
  term?.addEventListener('change', () => {
    if (term.value === 'monthly' || term.value === 'yearly') setPurpose('rent');
    if (term.value === 'offplan') setPurpose('sale');
  });
  radios.forEach((r) => r.addEventListener('change', () => {
    if (!term) return;
    if (r.value === 'sale' && (term.value === 'monthly' || term.value === 'yearly')) term.value = '';
    if (r.value === 'rent' && term.value === 'offplan') term.value = '';
  }));
  // Drop empty fields so result URLs stay clean.
  form.addEventListener('submit', () => {
    form.querySelectorAll('input, select').forEach((el) => { if (!el.value && el.name) el.disabled = true; });
  });
});

document.querySelectorAll('[data-autosubmit]').forEach((el) => el.addEventListener('change', () => el.form.submit()));

// Property photo gallery.
document.querySelectorAll('[data-gallery]').forEach((g) => {
  const main = g.querySelector('[data-gallery-main]');
  const thumbs = [...g.querySelectorAll('.gallery-thumbs button')];
  let index = 0;
  const show = (i) => {
    index = (i + thumbs.length) % thumbs.length;
    main.src = thumbs[index].dataset.src;
    thumbs.forEach((t, j) => t.classList.toggle('active', j === index));
    const counter = g.querySelector('[data-gallery-count]');
    if (counter) counter.textContent = `${index + 1} / ${thumbs.length}`;
  };
  thumbs.forEach((t, i) => t.addEventListener('click', () => show(i)));
  if (thumbs.length > 1) {
    main.style.cursor = 'pointer';
    main.addEventListener('click', () => show(index + 1));
    document.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') show(index + 1);
      if (e.key === 'ArrowLeft') show(index - 1);
    });
  }
});

// Broken remote image fallback.
const fallback = (img) => { if (!img.src.endsWith('/img/placeholder.svg')) img.src = '/img/placeholder.svg'; };
document.querySelectorAll('img').forEach((img) => {
  if (img.complete && img.naturalWidth === 0 && img.src) fallback(img);
  else img.addEventListener('error', () => fallback(img), { once: true });
});

// See-through header over the hero; solid once scrolled past it.
const header = document.querySelector('[data-header]');
const hero = document.querySelector('[data-hero]');
if (header && hero && document.body.classList.contains('has-hero')) {
  const inner = hero.querySelector('.hero-inner');
  const narrow = window.matchMedia('(max-width: 760px)');
  // On phones the photo only fills the top band (the search form sits below it on a solid colour), so turn solid after the band.
  const edge = () => (narrow.matches && inner ? inner.offsetTop + inner.offsetHeight : hero.offsetHeight);
  const update = () => header.classList.toggle('is-solid', window.scrollY > edge() - header.offsetHeight - 40);
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

// Wishlist hearts: save or remove without reloading the page.
const HEART_LABELS = { true: 'Remove from wishlist', false: 'Save to wishlist' };
let toastTimer;
const toast = (html) => {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.innerHTML = html;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 3500);
};
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-save]');
  if (!form) return;
  e.preventDefault();
  const btn = form.querySelector('button');
  btn.disabled = true;
  try {
    const res = await fetch(form.getAttribute('action'), { method: 'POST', body: new FormData(form), headers: { accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.login) { location.href = data.login; return; }
    if (!res.ok) throw new Error('save failed');
    // Update every heart for this property on the page.
    document.querySelectorAll(`[data-save][action="${form.getAttribute('action')}"]`).forEach((f) => {
      const b = f.querySelector('button');
      b.classList.toggle('is-saved', data.saved);
      b.setAttribute('aria-pressed', String(data.saved));
      b.title = HEART_LABELS[data.saved];
      if (b.hasAttribute('aria-label')) b.setAttribute('aria-label', b.getAttribute('aria-label').replace(/^[^:]+/, HEART_LABELS[data.saved]));
      f.querySelector('input[name=op]').value = data.saved ? 'remove' : 'add';
      const label = f.querySelector('[data-save-label]');
      if (label) label.textContent = data.saved ? 'Saved' : 'Save';
    });
    const count = document.querySelector('[data-wishlist-count]');
    if (count) { count.textContent = data.count; count.hidden = data.count === 0; }
    if (!data.saved && document.querySelector('[data-wishlist-grid]')) form.closest('.card')?.remove();
    toast(data.saved ? 'Saved to your wishlist. <a href="/account">View wishlist</a>' : 'Removed from your wishlist.');
  } catch {
    form.submit();
  } finally {
    btn.disabled = false;
  }
}, true);

// Wishlist enquiry: show how many properties are ticked.
const pickForm = document.querySelector('[data-wishlist-form]');
if (pickForm) {
  const out = pickForm.querySelector('[data-pick-count]');
  const update = () => {
    const n = document.querySelectorAll('input[name=pick][form="wishlist-enquiry"]:checked').length;
    out.textContent = n ? `${n} ${n === 1 ? 'property' : 'properties'} selected.` : 'Tick at least one property above.';
    pickForm.querySelectorAll('button[type=submit]').forEach((b) => { b.disabled = n === 0; });
  };
  document.addEventListener('change', (e) => { if (e.target.matches('input[name=pick]')) update(); });
  update();
}
