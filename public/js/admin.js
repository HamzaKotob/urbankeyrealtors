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
      if (file.size > 10 * 1024 * 1024) { alert(`${file.name} is larger than 10 MB and will be skipped.`); continue; }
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
