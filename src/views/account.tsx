import type { Property, Settings } from '../lib/types';
import type { Me } from '../lib/users';
import { Field, Honeypot, PropertyCard } from './components';

const authLink = (to: string, next: string, save: string) => `${to}?next=${encodeURIComponent(next)}${save ? `&save=${encodeURIComponent(save)}` : ''}`;

function AuthShell({ eyebrow, title, lede, children }: { eyebrow: string; title: string; lede: string; children: unknown }) {
  return (
    <>
      <section class="page-hero">
        <div class="wrap">
          <p class="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p class="lede">{lede}</p>
        </div>
      </section>
      <section class="section section-tight">
        <div class="wrap auth-wrap">
          <div class="panel auth-panel">{children as any}</div>
        </div>
      </section>
    </>
  );
}

export function LoginPage({ next, save = '', error, email = '' }: { next: string; save?: string; error?: string; email?: string }) {
  return (
    <AuthShell eyebrow="Your account" title="Sign in" lede="Sign in to see the properties you saved and keep your wishlist on every device.">
      <form method="post" action="/login">
        {save && !error && <p class="notice notice-info">Sign in or create a free account to save this property to your wishlist.</p>}
        {error && <p class="notice notice-err">{error}</p>}
        <input type="hidden" name="next" value={next} />
        {save && <input type="hidden" name="save" value={save} />}
        <Field label="Email" name="email" type="email" required autocomplete="email" value={email} />
        <Field label="Password" name="password" type="password" required autocomplete="current-password" />
        <button class="btn btn-primary btn-block" type="submit">Sign in</button>
      </form>
      <p class="auth-alt">New here? <a href={authLink('/signup', next, save)}>Create an account</a></p>
      <p class="auth-alt muted">Forgot your password? <a href="/contact">Contact us</a> and we will set a new one for you.</p>
    </AuthShell>
  );
}

export function SignupPage({ next, save = '', error, values = {} }: { next: string; save?: string; error?: string; values?: Record<string, string> }) {
  return (
    <AuthShell eyebrow="Your account" title="Create an account" lede="Save the properties you like, compare them later and share your shortlist with an advisor.">
      <form method="post" action="/signup">
        {error && <p class="notice notice-err">{error}</p>}
        <input type="hidden" name="next" value={next} />
        {save && <input type="hidden" name="save" value={save} />}
        <Field label="Full name" name="name" required autocomplete="name" value={values.name} />
        <Field label="Email" name="email" type="email" required autocomplete="email" value={values.email} />
        <Field label="Phone or WhatsApp" name="phone" type="tel" autocomplete="tel" value={values.phone} />
        <label class="field">
          <span>Password<em aria-hidden="true"> *</em></span>
          <input type="password" name="password" required minlength={8} autocomplete="new-password" aria-describedby="pw-hint" />
          <small id="pw-hint" class="field-hint">At least 8 characters.</small>
        </label>
        <Honeypot />
        <button class="btn btn-primary btn-block" type="submit">Create account</button>
      </form>
      <p class="auth-alt">Already have an account? <a href={authLink('/login', next, save)}>Sign in</a></p>
    </AuthShell>
  );
}

export function AccountPage({ s, me, items, welcome }: { s: Settings; me: Me; items: Property[]; welcome?: boolean }) {
  const first = me.name.split(' ')[0] || 'there';
  return (
    <>
      <section class="page-hero">
        <div class="wrap account-head">
          <div>
            <p class="eyebrow">Your wishlist</p>
            <h1>{welcome ? `Welcome, ${first}` : `Hello, ${first}`}</h1>
            <p class="lede">
              {items.length === 0
                ? 'You have not saved any properties yet. Tap the heart on any listing to keep it here.'
                : `You have saved ${items.length} ${items.length === 1 ? 'property' : 'properties'}.`}
            </p>
          </div>
          <form method="post" action="/logout"><button type="submit" class="btn btn-outline">Sign out</button></form>
        </div>
      </section>
      <section class="section section-tight">
        <div class="wrap">
          {items.length > 0 ? (
            <div class="grid" data-wishlist-grid>{items.map((p) => <PropertyCard p={p} s={s} />)}</div>
          ) : (
            <div class="empty">
              <a class="btn btn-primary" href="/properties">Browse properties</a>
            </div>
          )}
          <p class="account-meta muted">
            Signed in as {me.email}.{' '}
            <a href="/account/delete">Delete my account</a>
          </p>
        </div>
      </section>
    </>
  );
}

export function DeleteAccountPage({ me }: { me: Me }) {
  return (
    <AuthShell eyebrow="Your account" title="Delete your account" lede={`This removes the account for ${me.email} and its saved properties. It cannot be undone.`}>
      <form method="post" action="/account/delete">
        <button class="btn btn-danger btn-block" type="submit">Delete my account</button>
      </form>
      <p class="auth-alt"><a href="/account">Keep my account</a></p>
    </AuthShell>
  );
}
