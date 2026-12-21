import type { Property, Settings } from '../lib/types';
import type { Me } from '../lib/users';
import { Field, Honeypot, PropertyCard } from './components';

const authLink = (to: string, next: string, save: string) => `${to}?next=${encodeURIComponent(next)}${save ? `&save=${encodeURIComponent(save)}` : ''}`;

function GoogleButton({ next, save, label }: { next: string; save: string; label: string }) {
  return (
    <>
      <a class="btn btn-google btn-block" href={authLink('/auth/google', next, save)}>
        <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>
        {label}
      </a>
      <p class="auth-or"><span>or</span></p>
    </>
  );
}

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

export function LoginPage({ next, save = '', error, email = '', google = false, mail = false }: { next: string; save?: string; error?: string; email?: string; google?: boolean; mail?: boolean }) {
  return (
    <AuthShell eyebrow="Your account" title="Sign in" lede="Sign in to see the properties you saved and keep your wishlist on every device.">
      {save && !error && <p class="notice notice-info">Sign in or create a free account to save this property to your wishlist.</p>}
      {error && <p class="notice notice-err">{error}</p>}
      {google && <GoogleButton next={next} save={save} label="Continue with Google" />}
      <form method="post" action="/login">
        <input type="hidden" name="next" value={next} />
        {save && <input type="hidden" name="save" value={save} />}
        <Field label="Email" name="email" type="email" required autocomplete="email" value={email} />
        <Field label="Password" name="password" type="password" required autocomplete="current-password" />
        <button class="btn btn-primary btn-block" type="submit">Sign in</button>
      </form>
      <p class="auth-alt">New here? <a href={authLink('/signup', next, save)}>Create an account</a></p>
      {mail
        ? <p class="auth-alt muted"><a href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ''}`}>Forgot your password?</a></p>
        : google && <p class="auth-alt muted">Forgot your password? Use "Continue with Google" with the same email.</p>}
    </AuthShell>
  );
}

export function SignupPage({ next, save = '', error, values = {}, google = false }: { next: string; save?: string; error?: string; values?: Record<string, string>; google?: boolean }) {
  return (
    <AuthShell eyebrow="Your account" title="Create an account" lede="Save the properties you like, compare them later and share your shortlist with an advisor.">
      {error && <p class="notice notice-err">{error}</p>}
      {google && <GoogleButton next={next} save={save} label="Sign up with Google" />}
      <form method="post" action="/signup">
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

export function AccountPage({ s, me, items, welcome, phone = '', sent, error }: { s: Settings; me: Me; items: Property[]; welcome?: boolean; phone?: string; sent?: boolean; error?: string }) {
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
            <>
              <div class="grid" data-wishlist-grid>{items.map((p) => <PropertyCard p={p} s={s} select="wishlist-enquiry" />)}</div>
              <div class="panel wishlist-ask" id="ask">
                <h2>Ask an advisor about these properties</h2>
                <p class="muted">Tick the properties you want to ask about, add a note, and send it to us or open it in WhatsApp. An advisor will reply by email or phone.</p>
                {sent && <p class="notice notice-ok" role="status">Thank you, your message has been sent. An advisor will contact you shortly.</p>}
                {error && <p class="notice notice-err">{error}</p>}
                <form method="post" action="/account/enquire" id="wishlist-enquiry" data-wishlist-form>
                  <div class="two-col">
                    <label class="field">
                      <span>Phone or WhatsApp</span>
                      <input type="tel" name="phone" autocomplete="tel" value={phone} />
                    </label>
                    <label class="field">
                      <span>I would like to</span>
                      <select name="topic">
                        <option>Arrange viewings</option>
                        <option>Get more details and prices</option>
                        <option>Compare these properties</option>
                        <option>Make an offer</option>
                      </select>
                    </label>
                  </div>
                  <label class="field">
                    <span>Message</span>
                    <textarea name="message" rows={4} placeholder="Anything we should know, such as your budget or when you are free for a viewing."></textarea>
                  </label>
                  <p class="wishlist-ask-count muted" data-pick-count></p>
                  <div class="wishlist-ask-actions">
                    <button class="btn btn-primary" type="submit" name="via" value="email">Send to an advisor</button>
                    {s.whatsapp && <button class="btn btn-wa" type="submit" name="via" value="whatsapp" formtarget="_blank">Send on WhatsApp</button>}
                  </div>
                </form>
              </div>
            </>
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

export function ForgotPage({ email = '' }: { email?: string }) {
  return (
    <AuthShell eyebrow="Your account" title="Reset your password" lede="Enter the email you signed up with and we will send you a link to choose a new password.">
      <form method="post" action="/forgot-password">
        <Field label="Email" name="email" type="email" required autocomplete="email" value={email} />
        <Honeypot />
        <button class="btn btn-primary btn-block" type="submit">Send reset link</button>
      </form>
      <p class="auth-alt"><a href="/login">Back to sign in</a></p>
    </AuthShell>
  );
}

export function ForgotSentPage() {
  return (
    <AuthShell eyebrow="Your account" title="Check your email" lede="If an account uses that email, a link to reset the password is on its way.">
      <p class="notice notice-ok">The link works once and expires in one hour. If it does not arrive in a few minutes, check your spam folder.</p>
      <p class="auth-alt"><a href="/login">Back to sign in</a></p>
    </AuthShell>
  );
}

export function ResetPage({ token, error }: { token: string; error?: string }) {
  if (!token) {
    return (
      <AuthShell eyebrow="Your account" title="This link has expired" lede="Reset links work once and expire after one hour.">
        <a class="btn btn-primary btn-block" href="/forgot-password">Send a new link</a>
      </AuthShell>
    );
  }
  return (
    <AuthShell eyebrow="Your account" title="Choose a new password" lede="You will be signed in straight after.">
      <form method="post" action="/reset-password">
        {error && <p class="notice notice-err">{error}</p>}
        <input type="hidden" name="token" value={token} />
        <label class="field">
          <span>New password<em aria-hidden="true"> *</em></span>
          <input type="password" name="password" required minlength={8} autocomplete="new-password" aria-describedby="pw-hint" />
          <small id="pw-hint" class="field-hint">At least 8 characters.</small>
        </label>
        <button class="btn btn-primary btn-block" type="submit">Save new password</button>
      </form>
    </AuthShell>
  );
}
