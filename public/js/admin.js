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
document.querySelectorAll('form').forEach((form) => {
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
