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
