// Brand-video enquiry handler for yusufucuz.com/brands.
//
// A company writes a few lines about its place; this mails them to Yusuf with
// the sender as Reply-To. Nothing is stored: the private-tour Wix form is not
// used here, so a brand never lands among tour enquiries or their automations.
// If no mail route works the visitor gets an error and the page offers a plain
// mailto link instead.

import { sendGmail, gmailConfigured } from './_lib/gmail.js';
import { sendWixEmail, wixMailConfigured } from './_lib/wix-mail.js';

const SITE_ID = process.env.WIX_SITE_ID || '12ee5ea0-70a7-492f-8020-ffb27cbb630f';
const NOTIFY_TO = process.env.ENQUIRY_TO || 'info@yusufucuz.com';
const SENDER_EMAIL = process.env.ENQUIRY_FROM || 'info@yusufucuz.com';

function clean(value, max) {
  return String(value == null ? '' : value).replace(/[ \t\r]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

function oneLine(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function originAllowed(origin) {
  if (!origin) return true; // same-origin/server calls may omit Origin
  return /(^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$)|(\.vercel\.app$)|(yusufucuz\.com$)|(^https:\/\/fenerszymanski\.github\.io$)/.test(origin);
}

function parse(body) {
  const name = oneLine(body && body.name, 120);
  const company = oneLine(body && body.company, 160);
  const email = oneLine(body && body.email, 254).toLowerCase();
  const message = clean(body && body.message, 3000);
  const lang = body && body.lang === 'de' ? 'de' : 'en';
  const de = lang === 'de';

  if (name.length < 2) return { error: de ? 'Bitte geben Sie Ihren Namen an.' : 'Please enter your name.' };
  if (company.length < 2) return { error: de ? 'Bitte nennen Sie Ihr Unternehmen oder Ihren Ort.' : 'Please enter your company or place.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: de ? 'Bitte geben Sie eine gültige E-Mail-Adresse an.' : 'Please enter a valid email address.' };
  if (message.length < 10) return { error: de ? 'Bitte schreiben Sie ein paar Sätze über Ihren Ort.' : 'Please write a few lines about your place.' };

  return { value: { name, company, email, message, lang } };
}

async function notifyByEmail(v) {
  if (!wixMailConfigured() && !gmailConfigured()) return { status: 'not_configured' };

  const subject = `Brand video enquiry: ${v.company} (${v.name})`;
  const text = [
    'New brand-video enquiry from yusufucuz.com/brands',
    '',
    `Name:     ${v.name}`,
    `Company:  ${v.company}`,
    `Email:    ${v.email}`,
    `Language: ${v.lang === 'de' ? 'German' : 'English'}`,
    '',
    v.message,
    '',
    'Reply straight to this email to answer them.',
  ].join('\n');

  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1C1A15;line-height:1.6">
  <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#B0782A;margin:0 0 6px">New brand-video enquiry</p>
  <h2 style="font-family:Georgia,serif;font-weight:500;margin:0 0 16px">${escapeHtml(v.company)}</h2>
  <table style="border-collapse:collapse;font-size:15px">
    <tr><td style="padding:4px 16px 4px 0;color:#6B6357">Name</td><td style="padding:4px 0"><strong>${escapeHtml(v.name)}</strong></td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6B6357">Email</td><td style="padding:4px 0"><a href="mailto:${escapeHtml(v.email)}" style="color:#1B5E20">${escapeHtml(v.email)}</a></td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#6B6357">Page language</td><td style="padding:4px 0">${v.lang === 'de' ? 'German' : 'English'}</td></tr>
  </table>
  <p style="margin:18px 0 0;font-size:15px;white-space:pre-wrap">${escapeHtml(v.message)}</p>
  <p style="margin:20px 0 0;font-size:13px;color:#6B6357">Sent from the form on yusufucuz.com/brands. Reply straight to this email to answer them.</p>
</div>`;

  if (wixMailConfigured()) {
    const viaWix = await sendWixEmail({
      siteId: SITE_ID,
      to: NOTIFY_TO,
      subject,
      html,
      senderName: 'yusufucuz.com brands form',
      senderEmail: SENDER_EMAIL,
      replyTo: v.email,
    });
    if (viaWix.status === 'sent') return viaWix;
    if (!gmailConfigured()) return viaWix;
  }
  return sendGmail({ to: NOTIFY_TO, subject, text, html, headers: { 'Reply-To': v.email } });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const origin = String(req.headers.origin || '');
  if (origin && originAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  if (!originAllowed(origin)) {
    return res.status(403).json({ ok: false, error: 'This form can only be submitted from yusufucuz.com.' });
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};

  // Hidden field no person fills in. Answer as if it worked and send nothing.
  if (String(body.website || '').trim()) return res.status(201).json({ ok: true });

  const parsed = parse(body);
  if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });

  let mail;
  try { mail = await notifyByEmail(parsed.value); }
  catch (e) { mail = { status: 'failed', error: String(e?.message || 'unknown').slice(0, 200) }; }

  if (!mail || mail.status !== 'sent') {
    console.error('brand-enquiry: email failed', JSON.stringify(mail));
    return res.status(502).json({ ok: false, error: 'Could not send just now. Please email info@yusufucuz.com.' });
  }
  return res.status(201).json({ ok: true });
}
