import type { Child } from 'hono/jsx';
import { ASSET_VERSION } from '../../lib/version';

const NAV = [
  { href: '/admin', label: 'Overview', icon: 'M3 12l9-8 9 8M5 10v10h14V10' },
  { href: '/admin/properties', label: 'Properties', icon: 'M4 21V8l8-5 8 5v13M9 21v-6h6v6' },
  { href: '/admin/inquiries', label: 'Enquiries', icon: 'M4 5h16v12H8l-4 4z' },
  { href: '/admin/members', label: 'Members', icon: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M21 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8' },
  { href: '/admin/insights', label: 'Blog', icon: 'M4 19h16M6 16l4-5 3 3 5-7' },
  { href: '/admin/locations', label: 'Locations', icon: 'M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4' },
  { href: '/admin/content', label: 'Website content', icon: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5' },
  { href: '/admin/settings', label: 'Settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.5-1.5M5.5 18.5 7 17M17 17l1.5 1.5M5.5 5.5 7 7' },
];

export function AdminLayout({ title, path, children, siteName, newCount = 0, flash }: { title: string; path: string; children: Child; siteName: string; newCount?: number; flash?: string }) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>{title} · {siteName} dashboard</title>
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" href="/img/favicon.png" type="image/png" sizes="192x192" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href={`/css/admin.css?v=${ASSET_VERSION}`} />
      </head>
      <body>
        <div class="shell">
          <aside class="side">
            <a href="/admin" class="side-brand"><img src="/img/logo.png" alt={siteName} width="99" height="70" /><span class="sr">Dashboard</span></a>
            <nav>
              {NAV.map((n) => {
                const active = n.href === '/admin' ? path === '/admin' : path.startsWith(n.href);
                return (
                  <a href={n.href} class={active ? 'active' : ''}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={n.icon} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    <span>{n.label}</span>
                    {n.href === '/admin/inquiries' && newCount > 0 && <b class="pill">{newCount}</b>}
                  </a>
                );
              })}
            </nav>
            <div class="side-foot">
              <a href="/" target="_blank" rel="noopener">View website ↗</a>
              <form method="post" action="/admin/logout"><button type="submit" class="linkish">Sign out</button></form>
            </div>
          </aside>
          <main class="content">
            {flash && <div class="flash" role="status">{flash}</div>}
            {children}
          </main>
        </div>
        <script src={`/js/admin.js?v=${ASSET_VERSION}`} defer></script>
      </body>
    </html>
  );
}

export function LoginPage({ siteName, error, configured }: { siteName: string; error?: string; configured: boolean }) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>Sign in · {siteName}</title>
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" href="/img/favicon.png" type="image/png" sizes="192x192" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
        <link rel="stylesheet" href={`/css/admin.css?v=${ASSET_VERSION}`} />
      </head>
      <body class="login-body">
        <img class="login-logo" src="/img/logo-large.png" alt={siteName} width="170" height="120" />
        <form class="login-card" method="post" action="/admin/login">
          <h1>Dashboard sign in</h1>
          <p class="muted">Sign in to manage listings and enquiries.</p>
          {!configured && <p class="alert">The admin password is not set yet. Add ADMIN_PASSWORD and SESSION_SECRET as secrets (see the README).</p>}
          {error && <p class="alert">{error}</p>}
          <label class="f"><span>Username</span><input type="text" name="email" required autocomplete="username" autocapitalize="none" /></label>
          <label class="f"><span>Password</span><input type="password" name="password" required autocomplete="current-password" /></label>
          <button class="b b-primary b-block" type="submit">Sign in</button>
        </form>
      </body>
    </html>
  );
}
