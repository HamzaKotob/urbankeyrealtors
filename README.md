# Urban Key Realtors website

A real estate agency website with an admin dashboard, built to run entirely on Cloudflare:

- **Cloudflare Workers** runs the site (server-rendered pages, fast and SEO-friendly).
- **D1** (Cloudflare's SQL database) stores listings, enquiries, locations, site content and the photos you upload.
  Photos are shrunk in the browser before upload (max 2000 px, JPEG) and cached at Cloudflare's edge, so the free 5 GB database holds several thousand photos.

## What's included

**Public website**
- Home page: headline, property search, featured listings, countries, services, "list your property" band
- `/properties`: search and filter by buy/rent, ready/off-plan, residential/commercial, type, country, city, price and bedrooms, with sorting and pages
- `/property/<name>`: photo gallery, key facts, description, features, enquiry form, WhatsApp and call buttons, similar listings
- Country pages (`/lebanon`, `/cyprus`, `/uae`, and any country you add)
- `/gallery`, `/about`, `/contact` (form + FAQs), `/list-your-property` (owner valuation request)
- Visitor accounts: sign up, sign in (email and password, or Google), forgot-password reset by email, and a wishlist (`/account`). Tap the heart on any listing to save it; signed-out visitors are asked to sign in first and the property is saved right after
- Floating WhatsApp button, mobile menu, `sitemap.xml`, `robots.txt`, social-share tags, listing structured data

**Dashboard (`/admin`)**
- Overview: listing counts and the latest enquiries
- Properties: add, edit, delete, upload multiple photos, choose the cover photo, reorder photos, mark featured, hide or show
- Members: everyone who signed up, their contact details and saved properties; delete an account
- Enquiries inbox: contact form, property enquiries and owner listing requests; mark read, archive, delete, reply by email or WhatsApp
- Locations: add or edit countries (with their page image) and cities
- Website content: home page headline and text, about page, services, FAQs
- Settings: business name, phones, WhatsApp, email, address, hours, social links, currency symbol

## Deploy to Cloudflare (about 10 minutes)

You need a free Cloudflare account and Node.js 20 or newer.

```bash
npm install
npx wrangler login                       # opens the browser to sign in to Cloudflare

npx wrangler d1 create urbankey-db       # copy the printed database_id into wrangler.jsonc

npm run db:migrate                       # creates the tables
npm run db:seed                          # optional: sample listings and text (edit them later in the dashboard)

npx wrangler secret put ADMIN_PASSWORD   # the dashboard password
npx wrangler secret put SESSION_SECRET   # any long random string, e.g. from: openssl rand -hex 32
```

Then open `wrangler.jsonc` and set `ADMIN_EMAIL` to the username (or email) you will sign in with, and deploy:

```bash
npm run deploy
```

Wrangler prints your site address (`https://urbankey-realtors.<you>.workers.dev`). The dashboard is at `/admin`.

**Custom domain:** in the Cloudflare dashboard go to Workers & Pages → urbankey-realtors → Settings → Domains & Routes → Add → Custom domain, and enter e.g. `urbankeyrealtors.com` (the domain must be on your Cloudflare account).

## Sign in with Google (optional)

The "Continue with Google" button appears once both secrets below are set.

1. Go to https://console.cloud.google.com/ → create (or pick) a project.
2. **APIs & Services → OAuth consent screen**: choose *External*, fill in the app name, support email and logo, then publish it.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type *Web application*. Under **Authorized redirect URIs** add `https://<your site>/auth/google/callback` (one line for each address the site uses, e.g. the workers.dev address and your custom domain).
4. Save the two values:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

## Password reset emails (optional)

The "Forgot your password?" link appears once the site can send email. You need your own domain (e.g. urbankeyrealtors.com) and one of:

- **Resend** (free up to 3,000 emails a month): sign up at resend.com, add and verify your domain, create an API key, then run `npx wrangler secret put RESEND_API_KEY`.
- **Cloudflare Email Service**: onboard your domain under Email → Email Sending in the Cloudflare dashboard, then add `"send_email": [{ "name": "EMAIL" }]` to `wrangler.jsonc`.

Then set the sender address in `wrangler.jsonc` under `vars`, e.g. `"MAIL_FROM": "no-reply@urbankeyrealtors.com"`, and deploy.

## Run it on your computer

```bash
npm install
cp .dev.vars.example .dev.vars           # local password: change-me
npm run db:migrate:local
npm run db:seed:local
npm run dev                              # http://localhost:8787, dashboard at /admin (admin@example.com / change-me)
```

## Project layout

```
src/index.tsx            app entry, photo serving, 404 page
src/routes/public.tsx    public pages and form handling
src/routes/admin.tsx     dashboard pages and actions
src/views/               page templates (public and admin)
src/lib/                 database queries, photo storage, login, formatting
public/                  CSS, JavaScript, logo
migrations/              database tables
seed/seed.sql            sample content
```

## Notes

- Sample listing photos link to Unsplash. Replace them with your own photos from the dashboard.
- Contact details in the sample content are placeholders. Set the real ones in Dashboard → Settings.
- Forms have a hidden spam trap. If spam becomes a problem, add Cloudflare Turnstile.
- Visitor passwords are hashed (PBKDF2, 100,000 rounds) and sessions are signed with `SESSION_SECRET`. After pulling this change, run `npm run db:migrate` once to add the accounts tables.
- Dashboard sign-in uses one admin account set through secrets. Change the password any time with `npx wrangler secret put ADMIN_PASSWORD`.
