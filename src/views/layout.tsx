import type { Child } from 'hono/jsx';
import { ASSET_VERSION } from '../lib/version';
import type { Settings } from '../lib/types';
import { telLink, waLink } from '../lib/format';
import type { Me } from '../lib/users';
import { MeContext } from './components';

type LayoutProps = {
  s: Settings;
  title?: string;
  description?: string;
  image?: string;
  path?: string;
  children: Child;
  countries?: { slug: string; name: string }[];
  overlayHeader?: boolean;
  me?: Me | null;
  noindex?: boolean;
};

export function Layout({ s, title, description, image, path = '/', children, countries = [], overlayHeader = false, me = null, noindex = false }: LayoutProps) {
  const site = s.site_name || 'Real Estate';
  const fullTitle = title ? `${title} | ${site}` : s.seo_title || `${site} | Real estate in Lebanon, Cyprus and the UAE`;
  const desc = description || s.seo_description || `${site} is a real estate agency in Lebanon, Cyprus and the UAE. Browse apartments, villas, offices and off-plan projects for sale and rent, with one advisor from viewing to signature.`;
  const nav = [
    { href: '/properties', label: 'Properties' },
    { href: '/gallery', label: 'Gallery' },
    { href: '/blog', label: 'Blog' },
    { href: '/about', label: 'About us' },
    { href: '/list-your-property', label: 'List your property' },
  ];
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{fullTitle}</title>
        <meta name="description" content={desc} />
        {noindex && <meta name="robots" content="noindex" />}
        <meta property="og:title" content={fullTitle} />
        <meta property="og:description" content={desc} />
        {image && <meta property="og:image" content={image} />}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={site} />
        {s.google_site_verification && <meta name="google-site-verification" content={s.google_site_verification.replace(/^.*content="([^"]+)".*$/s, '$1').trim()} />}
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" href="/img/favicon.png" type="image/png" sizes="192x192" />
        <link rel="apple-touch-icon" href="/img/apple-touch-icon.png" />
        <meta name="theme-color" content="#142624" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href={`/css/site.css?v=${ASSET_VERSION}`} />
      </head>
      <body class={overlayHeader ? 'has-hero' : undefined} data-signed-in={me ? '1' : undefined}>
        <a class="skip" href="#main">Skip to content</a>
        <header class="site-header" data-header>
          <div class="wrap header-row">
            <a href="/" class="brand" aria-label={`${site} home`}>
              <img src="/img/logo.png" alt={site} width="79" height="56" />
            </a>
            <input type="checkbox" id="nav-toggle" class="nav-toggle" aria-label="Open menu" />
            <label for="nav-toggle" class="nav-burger" aria-hidden="true"><span></span></label>
            <nav class="main-nav" aria-label="Main">
              {nav.map((n) => (
                <a href={n.href} aria-current={path.startsWith(n.href) ? 'page' : undefined}>{n.label}</a>
              ))}
              <a href={me ? '/account' : '/login'} class="nav-account" aria-current={path.startsWith('/account') ? 'page' : undefined}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.3C1.5 8 3.6 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.5 0 5.6 3.5 4.4 6.7-1.8 4.7-9.3 9.3-9.3 9.3Z" /></svg>
                {me ? <>Wishlist <b class="nav-count" data-wishlist-count hidden={me.saved.size === 0}>{me.saved.size}</b></> : 'Sign in'}
              </a>
              <a href="/contact" class="btn btn-small">Contact us</a>
            </nav>
          </div>
        </header>
        <main id="main"><MeContext.Provider value={me}>{children}</MeContext.Provider></main>
        <footer class="site-footer">
          <div class="wrap footer-grid">
            <div>
              <a href="/" class="brand brand-light">
                <img src="/img/logo-large.png" alt={site} width="155" height="110" />
              </a>
              <p class="muted-light">{s.tagline}</p>
            </div>
            <div>
              <h3>Explore</h3>
              <a href="/properties">All properties</a>
              <a href="/properties?purpose=sale">For sale</a>
              <a href="/properties?purpose=rent">For rent</a>
              <a href="/properties?status=offplan">Off-plan</a>
              <a href="/gallery">Gallery</a>
              <a href="/blog">Blog</a>
            </div>
            <div>
              <h3>Countries</h3>
              {countries.map((c) => <a href={`/${c.slug}`}>{c.name}</a>)}
              <a href="/list-your-property">List your property</a>
            </div>
            <div>
              <h3>Contact</h3>
              {s.phone_primary && <a href={telLink(s.phone_primary)}>{s.phone_primary}</a>}
              {s.phone_secondary && <a href={telLink(s.phone_secondary)}>{s.phone_secondary}</a>}
              {s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}
              {s.address && <span>{s.address}</span>}
              {s.whatsapp && <a href={waLink(s.whatsapp)} class="footer-wa">WhatsApp us</a>}
            </div>
          </div>
          <div class="wrap footer-bottom">
            <span>© {new Date().getFullYear()} {site}. All rights reserved.</span>
            <span class="socials">
              {s.instagram && <a href={s.instagram}>Instagram</a>}
              {s.facebook && <a href={s.facebook}>Facebook</a>}
              {s.linkedin && <a href={s.linkedin}>LinkedIn</a>}
            </span>
          </div>
        </footer>
        {s.whatsapp && (
          <a class="wa-float" href={waLink(s.whatsapp, `Hello ${site}, I have a question.`)} aria-label="Chat on WhatsApp">
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3Z"/></svg>
          </a>
        )}
        <script src={`/js/site.js?v=${ASSET_VERSION}`} defer></script>
      </body>
    </html>
  );
}
