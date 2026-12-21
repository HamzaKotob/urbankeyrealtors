import type { Env } from './types';

type Mail = { to: string; subject: string; text: string; html: string; fromName?: string; replyTo?: string };

/** Email can be sent once MAIL_FROM is set and either the EMAIL binding or RESEND_API_KEY is configured. */
export const mailEnabled = (env: Env) => !!(env.MAIL_FROM && (env.EMAIL || env.RESEND_API_KEY));

export async function sendMail(env: Env, m: Mail): Promise<boolean> {
  if (!mailEnabled(env)) return false;
  const from = env.MAIL_FROM!;
  try {
    if (env.EMAIL) {
      // Cloudflare Email Service (Workers binding).
      await env.EMAIL.send({ from: { email: from, name: m.fromName }, to: m.to, subject: m.subject, text: m.text, html: m.html, ...(m.replyTo ? { replyTo: m.replyTo } : {}) } as Parameters<NonNullable<Env['EMAIL']>['send']>[0]);
      return true;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: m.fromName ? `${m.fromName.replace(/[<>"]/g, '')} <${from}>` : from, to: [m.to], subject: m.subject, text: m.text, html: m.html, ...(m.replyTo ? { reply_to: m.replyTo } : {}) }),
    });
    if (!res.ok) console.error('Resend failed', res.status, await res.text());
    return res.ok;
  } catch (err) {
    console.error('Email send failed', err);
    return false;
  }
}

const escHtml = (v: string) => v.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/**
 * Email a new website request to the agency's notification address (the "listing_notify_email" setting).
 * Returns the send promise, or null when email is not set up; pass it to waitUntil so the visitor doesn't wait.
 */
export function notifyAgency(
  env: Env,
  s: Record<string, string>,
  origin: string,
  n: { subject: string; intro: string; rows: [string, string][]; replyTo?: string; replyName?: string },
): Promise<boolean> | null {
  const to = (s.listing_notify_email || '').trim();
  if (!to || !mailEnabled(env)) return null;
  const filled = n.rows.filter(([, v]) => v);
  return sendMail(env, {
    to,
    replyTo: n.replyTo,
    fromName: s.site_name || 'Website',
    subject: n.subject,
    text: `${n.intro}\n\n${filled.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nAll requests: ${origin}/admin/inquiries`,
    html: `<p>${escHtml(n.intro)}</p><table cellpadding="6" style="border-collapse:collapse">${filled.map(([k, v]) => `<tr><td style="color:#666;vertical-align:top">${escHtml(k)}</td><td style="white-space:pre-wrap">${escHtml(v)}</td></tr>`).join('')}</table><p><a href="${origin}/admin/inquiries">Open enquiries in the dashboard</a>.${n.replyName ? ` Reply to this email to answer ${escHtml(n.replyName)} directly.` : ''}</p>`,
  });
}
