// Confirm destructive actions.
document.querySelectorAll('form[data-confirm]').forEach((f) => f.addEventListener('submit', (e) => { if (!confirm(f.dataset.confirm)) e.preventDefault(); }));
document.querySelectorAll('[data-confirm-btn]').forEach((b) => b.addEventListener('click', (e) => { if (!confirm(b.dataset.confirmBtn)) e.preventDefault(); }));
document.querySelectorAll('[data-autosubmit]').forEach((el) => el.addEventListener('change', () => el.form.submit()));

// Property form: show sale-only or rent-only fields.
const purpose = document.querySelector('[data-purpose]');
if (purpose) {
  const sync = () => {
    document.querySelectorAll('[data-show-sale]').forEach((el) => (el.hidden = purpose.value !== 'sale'));
    document.querySelectorAll('[data-show-rent]').forEach((el) => (el.hidden = purpose.value !== 'rent'));
  };
  purpose.addEventListener('change', sync);
  sync();
}

// Limit the city list to the chosen country.
const country = document.querySelector('#property-form [data-country]');
const city = document.querySelector('#property-form [data-city]');
if (country && city) {
  const sync = () => {
    for (const o of city.options) {
      if (!o.value) continue;
      const show = !country.value || o.dataset.country === country.value;
      o.hidden = !show;
      if (!show && o.selected) city.value = '';
    }
    for (const g of city.querySelectorAll('optgroup')) g.hidden = !!country.value && g.dataset.country !== country.value;
  };
  country.addEventListener('change', sync);
  sync();
}

// Preview photos before upload.
document.querySelectorAll('[data-preview]').forEach((input) => {
  const out = input.parentElement.querySelector('[data-preview-out]');
  input.addEventListener('change', () => {
    out.innerHTML = '';
    for (const file of input.files) {
      if (file.size > 25 * 1024 * 1024) { alert(`${file.name} is larger than 25 MB and will be skipped.`); continue; }
      const img = document.createElement('img');
      img.src = URL.createObjectURL(file);
      out.appendChild(img);
    }
  });
});

// Opening a new enquiry marks it as read.
document.querySelectorAll('details[data-inq]').forEach((d) => {
  if (location.hash === `#${d.id}`) d.open = true;
  const ping = () => {
    if (!d.open || d.dataset.status !== 'new') return;
    d.dataset.status = 'read';
    fetch(`/admin/inquiries/${d.dataset.inq}/seen`, { method: 'POST' });
    d.classList.remove('inq-new');
    d.querySelector('.pill')?.remove();
  };
  d.addEventListener('toggle', ping);
  ping();
});

// Shrink photos in the browser before upload (max 2000 px, JPEG ~80%),
// so they upload fast and fit comfortably in the database.
const MAX_SIDE = 2000;
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 900 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
document.querySelectorAll('form:not([data-import]):not([data-bulk-photos])').forEach((form) => {
  const inputs = [...form.querySelectorAll('input[type=file]')];
  if (!inputs.length) return;
  let ready = false;
  form.addEventListener('submit', async (e) => {
    if (ready || !inputs.some((i) => i.files.length)) return;
    e.preventDefault();
    const btn = form.querySelector('button[type=submit], button:not([type])');
    if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = 'Preparing photos…'; }
    for (const input of inputs) {
      const dt = new DataTransfer();
      for (const f of input.files) dt.items.add(await shrink(f));
      input.files = dt.files;
    }
    ready = true;
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label; }
    form.requestSubmit ? form.requestSubmit(btn || undefined) : form.submit();
  });
});

// Spreadsheet import: parse once, then send rows in small batches with a progress bar.
document.querySelectorAll('form[data-import]').forEach((form) => {
  const out = form.querySelector('[data-progress]');
  const btn = form.querySelector('button');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.querySelector('input[type=file]');
    if (!input.files.length) return;
    btn.disabled = true;
    out.hidden = false;
    out.innerHTML = '<p>Reading file…</p><div class="bar"><i></i></div>';
    const bar = out.querySelector('.bar i');
    const say = (html) => { out.querySelector('p').innerHTML = html; };
    try {
      const fd = new FormData();
      fd.append('file', input.files[0]);
      const pr = await fetch('/admin/properties/import/parse', { method: 'POST', body: fd });
      const parsed = await pr.json();
      if (!pr.ok) throw new Error(parsed.error || 'Could not read the file.');
      const rows = parsed.rows;
      const total = { created: 0, updated: 0, errors: [] };
      for (let i = 0; i < rows.length; i += 10) {
        say(`Importing rows ${i + 1} to ${Math.min(i + 10, rows.length)} of ${rows.length}…`);
        const r = await fetch('/admin/properties/import/rows', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rows: rows.slice(i, i + 10) }) });
        if (!r.ok) { total.errors.push(`Rows ${i + 2} to ${i + 11}: the server returned an error.`); continue; }
        const j = await r.json();
        total.created += j.created; total.updated += j.updated; total.errors.push(...j.errors);
        bar.style.width = `${Math.round(((i + 10) / rows.length) * 100)}%`;
      }
      bar.style.width = '100%';
      const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      out.innerHTML = `<p class="${total.errors.length ? 'alert' : 'flash'}">${total.created} created, ${total.updated} updated${total.errors.length ? `, ${total.errors.length} problems` : ''}. <a href="/admin/properties">View properties</a></p>` +
        (total.errors.length ? `<ul class="small">${total.errors.slice(0, 50).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
    } catch (err) {
      out.innerHTML = `<p class="alert">${err.message}</p>`;
    }
    btn.disabled = false;
  });
});

// Bulk photos: shrink and upload one at a time, logging each result.
document.querySelectorAll('form[data-bulk-photos]').forEach((form) => {
  const log = document.querySelector('[data-log]');
  const btn = form.querySelector('button');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.querySelector('input[type=file]');
    const files = [...input.files];
    if (!files.length) return;
    btn.disabled = true;
    log.innerHTML = '';
    let done = 0;
    for (const f of files) {
      const li = document.createElement('li');
      li.textContent = `${f.name}: uploading…`;
      log.prepend(li);
      try {
        const fd = new FormData();
        fd.append('property_id', form.property_id.value);
        fd.append('photos', await shrink(f), f.name);
        const r = await fetch('/admin/photos/upload', { method: 'POST', body: fd, headers: { accept: 'application/json' } });
        const j = await r.json();
        const res = j.results[0];
        li.className = res.ok ? 'ok' : 'bad';
        li.innerHTML = '';
        const b = document.createElement('b'); b.textContent = f.name;
        li.append(b, ` ${res.message}`);
      } catch {
        li.className = 'bad';
        li.textContent = `${f.name}: upload failed, try again.`;
      }
      btn.textContent = `Uploading ${++done} of ${files.length}…`;
    }
    btn.textContent = 'Upload photos';
    btn.disabled = false;
    input.value = '';
  });
});

// Properties list: changing country clears the city filter.
document.querySelectorAll('form[data-filters]').forEach((form) => {
  form.country?.addEventListener('change', () => { if (form.city) form.city.value = ''; }, true);
});

// Properties list: select rows and apply a bulk action.
document.querySelectorAll('form[data-bulk]').forEach((form) => {
  const bar = form.querySelector('[data-bulk-bar]');
  const count = form.querySelector('[data-bulk-count]');
  const apply = form.querySelector('[data-bulk-apply]');
  const all = document.querySelector('[data-select-all]');
  const boxes = [...document.querySelectorAll('[data-select]')];
  const update = () => {
    const n = boxes.filter((b) => b.checked).length;
    bar.hidden = n === 0;
    count.textContent = `${n} selected`;
    if (all) { all.checked = n > 0 && n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; }
    boxes.forEach((b) => b.closest('tr').classList.toggle('is-selected', b.checked));
    apply.className = form.querySelector('select[name=action]').value === 'delete' ? 'b b-danger' : 'b';
  };
  boxes.forEach((b) => b.addEventListener('change', update));
  all?.addEventListener('change', () => { boxes.forEach((b) => (b.checked = all.checked)); update(); });
  form.querySelector('[data-bulk-clear]').addEventListener('click', () => { boxes.forEach((b) => (b.checked = false)); update(); });
  form.querySelector('select[name=action]').addEventListener('change', update);
  // Shift-click to select a range.
  let last = null;
  boxes.forEach((b, i) => b.addEventListener('click', (e) => {
    if (e.shiftKey && last != null) { const [a, z] = [Math.min(last, i), Math.max(last, i)]; for (let j = a; j <= z; j++) boxes[j].checked = b.checked; update(); }
    last = i;
  }));
  form.addEventListener('submit', (e) => {
    const n = boxes.filter((b) => b.checked).length;
    const act = form.querySelector('select[name=action]');
    if (act.value === 'delete' && !confirm(`Delete ${n} ${n === 1 ? 'property' : 'properties'} and all their photos? This cannot be undone.`)) e.preventDefault();
  });
  update();
});

// Enquiries: select all / count / enable "Delete selected".
(() => {
  const all = document.querySelector('[data-inq-all]');
  if (!all) return;
  const picks = [...document.querySelectorAll('.inq-pick')];
  const count = document.querySelector('[data-inq-count]');
  const del = document.querySelector('[data-inq-del]');
  const sync = () => {
    const n = picks.filter((p) => p.checked).length;
    count.textContent = `${n} selected`;
    del.disabled = n === 0;
    all.checked = n > 0 && n === picks.length;
    all.indeterminate = n > 0 && n < picks.length;
  };
  all.addEventListener('change', () => { picks.forEach((p) => { p.checked = all.checked; }); sync(); });
  picks.forEach((p) => p.addEventListener('change', sync));
  sync();
})();
