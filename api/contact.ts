/**
 * POST /api/contact — sends a site lead to Shira by email through Resend.
 *
 * Runs on the server (a Vercel Function, and the Vite dev server locally), so the
 * Resend API key never reaches the browser.
 *
 * Environment variables:
 *   RESEND_API_KEY      required — from https://resend.com/api-keys
 *   CONTACT_TO_EMAIL    who receives the leads (default: Shira's address)
 *   CONTACT_FROM_EMAIL  sender; must be on a domain verified in Resend
 *                       (default: Resend's test sender, which can only mail the account owner)
 *   RESEND_AUDIENCE_ID  optional — a Resend audience; chumash-party leads are added to it as
 *                       contacts, so Shira can email them all later (Resend → Broadcasts)
 *   GOOGLE_SHEET_URL    optional — the Apps Script web-app URL; every lead is also added as a
 *                       row in Shira's Google Sheet (see scripts/google-sheet-leads.gs)
 *   GOOGLE_SHEET_SECRET optional — must match SECRET in that script, so only this site can write
 *
 * Once CONTACT_FROM_EMAIL is set (a verified domain), a chumash-party visitor who asked for
 * the trailer also gets an email with a link back to it.
 */

const RESEND_URL = 'https://api.resend.com/emails'
/**
 * Lowercase on purpose: until a domain is verified, Resend only delivers to the account
 * owner's address and compares it case-sensitively ("Sh…" was rejected with a 403).
 */
const DEFAULT_TO = 'sh0548445344@gmail.com'
const DEFAULT_FROM = 'האתר של שירה עזרא <onboarding@resend.dev>'

/** Vercel rejects request bodies over 4.5MB; base64 adds about a third. */
export const MAX_ATTACHMENT_BYTES = 3_000_000
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

type FormKind = 'contact' | 'marathon' | 'chumash'

/** Chumash-party landing page: unlocking the trailer, or asking for a quote. */
type ChumashIntent = 'trailer' | 'quote'

type Attachment = { filename: string; type: string; content: string }

type Lead = {
  form: FormKind
  name: string
  phone: string
  email: string
  message: string
  business: string
  plan: string
  company: string
  attachment: Attachment | null
  institution: string
  role: string
  intent: ChumashIntent
}

const LIMITS = { name: 120, phone: 40, email: 160, message: 4000, business: 160, plan: 120, institution: 160, role: 80 }

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function str(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function readAttachment(raw: unknown): Attachment | null | 'invalid' {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Record<string, unknown>
  const filename = str(a.filename, 120).replace(/[\\/]/g, '_')
  const type = str(a.type, 60)
  const content = typeof a.content === 'string' ? a.content : ''
  if (!filename || !content || !ALLOWED_TYPES.includes(type)) return 'invalid'
  if (!/^[A-Za-z0-9+/]+=*$/.test(content)) return 'invalid'
  if (Math.floor((content.length * 3) / 4) > MAX_ATTACHMENT_BYTES) return 'invalid'
  return { filename, type, content }
}

function parseLead(body: unknown): Lead | string {
  if (!body || typeof body !== 'object') return 'bad-request'
  const b = body as Record<string, unknown>
  const form: FormKind = b.form === 'marathon' || b.form === 'chumash' ? b.form : 'contact'
  const attachment = readAttachment(b.attachment)
  if (attachment === 'invalid') return 'bad-attachment'
  const lead: Lead = {
    form,
    name: str(b.name, LIMITS.name),
    phone: str(b.phone, LIMITS.phone),
    email: str(b.email, LIMITS.email),
    message: str(b.message, LIMITS.message),
    business: str(b.business, LIMITS.business),
    plan: str(b.plan, LIMITS.plan),
    company: str(b.company, 200),
    attachment: form === 'marathon' ? attachment : null,
    institution: str(b.institution, LIMITS.institution),
    role: str(b.role, LIMITS.role),
    intent: b.intent === 'quote' ? 'quote' : 'trailer',
  }
  if (form === 'chumash') {
    // The trailer form asks only for a name and phone; the quote form also needs an email.
    if (!lead.name || !lead.phone) return 'missing-fields'
    if (lead.intent === 'quote' && !lead.email) return 'missing-fields'
  } else {
    if (!lead.name || !lead.phone) return 'missing-fields'
    if (form === 'marathon' && !lead.email) return 'missing-fields'
  }
  if (lead.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) return 'bad-email'
  return lead
}

function chumashEmail(lead: Lead): { subject: string; heading: string; rows: [string, string][] } {
  const quote = lead.intent === 'quote'
  return {
    subject: `${quote ? 'בקשת הצעת מחיר' : 'צפייה בטריילר'} — מסיבת חומש — ${lead.institution ? `${lead.institution} — ` : ''}${lead.name}`,
    heading: quote ? 'בקשת הצעת מחיר למסיבת החומש' : 'מישהו פתח את הטריילר של מסיבת החומש',
    rows: [
      ['שם', lead.name],
      ['מוסד', lead.institution || '—'],
      ['תפקיד', lead.role || '—'],
      ['מייל', lead.email || '—'],
      ['טלפון', lead.phone || '—'],
      ...(quote ? ([['ערכה', lead.plan || '—']] as [string, string][]) : []),
      ...(quote ? ([['הודעה', lead.message || '(ללא הודעה נוספת)']] as [string, string][]) : []),
    ],
  }
}

function buildEmail(lead: Lead) {
  if (lead.form === 'chumash') {
    const { subject, heading, rows } = chumashEmail(lead)
    return renderEmail(subject, heading, rows, Boolean(lead.email))
  }
  const rows: [string, string][] =
    lead.form === 'marathon'
      ? [
          ['שם', lead.name],
          ['שם העסק', lead.business || '—'],
          ['מייל', lead.email],
          ['טלפון', lead.phone],
          ['המסלול', lead.plan || '—'],
          ['לוגו / חתימה', lead.attachment ? `מצורף: ${lead.attachment.filename}` : 'לא צורף'],
        ]
      : [
          ['שם', lead.name],
          ['טלפון', lead.phone],
          ['מייל', lead.email || '—'],
          ['הודעה', lead.message || '(ללא הודעה נוספת)'],
        ]

  const subject =
    lead.form === 'marathon'
      ? `מרתון הנפשות — ${lead.name}${lead.business ? ` — ${lead.business}` : ''}`
      : `פנייה מהאתר — ${lead.name}`
  const heading = lead.form === 'marathon' ? 'פנייה חדשה ממרתון הנפשות' : 'פנייה חדשה מהאתר'
  return renderEmail(subject, heading, rows, Boolean(lead.email))
}

function renderEmail(subject: string, heading: string, rows: [string, string][], canReply: boolean) {
  const htmlRows = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 0 6px 16px;color:#45405c;white-space:nowrap;vertical-align:top">${escapeHtml(label)}</td>` +
        `<td style="padding:6px 0;color:#150440;font-weight:600;white-space:pre-wrap">${escapeHtml(value)}</td></tr>`,
    )
    .join('')

  const html =
    `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6">` +
    `<h2 style="margin:0 0 12px;color:#301ab3">${escapeHtml(heading)}</h2>` +
    `<table style="border-collapse:collapse">${htmlRows}</table>` +
    (canReply ? `<p style="color:#45405c">אפשר להשיב למייל הזה כדי לענות ישירות.</p>` : '') +
    `</div>`

  const text = [heading, '', ...rows.map(([label, value]) => `${label}: ${value}`)].join('\n')

  return { subject, html, text }
}

const RESEND_AUDIENCES_URL = 'https://api.resend.com/audiences'

/** Saves a chumash-party lead as a contact in Shira's Resend audience, for later mailings. */
async function addToAudience(lead: Lead, apiKey: string) {
  const audienceId = process.env.RESEND_AUDIENCE_ID?.trim()
  if (!audienceId || !lead.email) return
  const [firstName, ...rest] = lead.name.split(/\s+/)
  const res = await fetch(`${RESEND_AUDIENCES_URL}/${encodeURIComponent(audienceId)}/contacts`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: lead.email, first_name: firstName, last_name: rest.join(' '), unsubscribed: false }),
  })
  if (!res.ok) console.error('[contact] Could not add the lead to the audience', res.status, await res.text())
}

/**
 * Mails the trailer link to the visitor who unlocked it. Only with a verified sending domain:
 * Resend's test sender can mail nobody but the account owner.
 */
async function sendTrailerToLead(lead: Lead, apiKey: string, requestUrl: string): Promise<boolean> {
  const from = process.env.CONTACT_FROM_EMAIL?.trim()
  if (!from || !lead.email || lead.intent !== 'trailer') return false
  const origin = process.env.SITE_URL?.trim().replace(/\/$/, '') || new URL(requestUrl).origin
  const link = `${origin}/chumash?watch=1`
  const name = escapeHtml(lead.name)
  const html =
    `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px;line-height:1.7;background:#13142a;color:#f6ecd2;padding:32px;border-radius:16px">` +
    `<h2 style="margin:0 0 8px;color:#f0c35a">${name}, הטריילר מחכה לך</h2>` +
    `<p style="margin:0 0 20px">הנה הקישור לטריילר של מסיבת החומש <strong>"חלקינו בתורתך"</strong> — סיפור על בחור ישיבה, שבעה יתומים ופת לחם אחת, שהילדים שלכם יעלו על הבמה.</p>` +
    `<p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;background:#f0c35a;color:#13142a;padding:14px 28px;border-radius:999px;font-weight:700;text-decoration:none">לצפייה בטריילר ←</a></p>` +
    `<p style="margin:0;color:#c9bfa4">רוצים לבדוק תאריך פנוי? פשוט עונים למייל הזה.</p></div>`
  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [lead.email],
      reply_to: (process.env.CONTACT_TO_EMAIL || DEFAULT_TO).trim().toLowerCase(),
      subject: 'הטריילר של "חלקינו בתורתך" — מסיבת חומש',
      html,
      text: `${lead.name}, הנה הקישור לטריילר של מסיבת החומש "חלקינו בתורתך": ${link}`,
    }),
  })
  if (!res.ok) console.error('[contact] Could not mail the trailer to the lead', res.status, await res.text())
  return res.ok
}

const SHEET_TABS: Record<FormKind, string> = {
  chumash: 'מסיבת חומש',
  marathon: 'מרתון הנפשות',
  contact: 'צור קשר',
}

/**
 * Adds the lead as a row in Shira's Google Sheet, through the Apps Script web app whose URL is
 * GOOGLE_SHEET_URL (the script is in scripts/google-sheet-leads.gs). Failures are only logged.
 */
async function saveToSheet(lead: Lead) {
  const url = process.env.GOOGLE_SHEET_URL?.trim()
  if (!url) return
  const chumash = lead.form === 'chumash'
  const row = {
    secret: process.env.GOOGLE_SHEET_SECRET?.trim() || '',
    tab: SHEET_TABS[lead.form],
    fields: {
      'סוג הפנייה': chumash ? (lead.intent === 'quote' ? 'בקשת פרטים' : 'צפייה בטריילר') : '',
      'שם': lead.name,
      'מוסד / עסק': chumash ? lead.institution : lead.business,
      'תפקיד': lead.role,
      'טלפון': lead.phone,
      'מייל': lead.email,
      'ערכה / מסלול': lead.plan,
      'הודעה': lead.message,
      'קובץ מצורף': lead.attachment ? lead.attachment.filename : '',
    },
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(row),
      redirect: 'follow',
    })
    const reply = await res.text()
    if (!res.ok || !reply.includes('"ok":true')) {
      console.error('[contact] The Google Sheet did not save the lead', res.status, reply.slice(0, 300))
    }
  } catch (error) {
    console.error('[contact] Could not reach the Google Sheet', error)
  }
}

/** Resolves to whether the trailer link was mailed to the visitor. */
async function chumashExtras(lead: Lead, apiKey: string, requestUrl: string): Promise<boolean> {
  if (lead.form !== 'chumash') return false
  const [, mailed] = await Promise.allSettled([
    addToAudience(lead, apiKey),
    sendTrailerToLead(lead, apiKey, requestUrl),
  ])
  return mailed.status === 'fulfilled' && mailed.value
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json(400, { ok: false, error: 'bad-request' })
  }

  const lead = parseLead(body)
  if (typeof lead === 'string') return json(400, { ok: false, error: lead })

  // Honeypot filled in: a bot. Pretend it worked and send nothing.
  if (lead.company) return json(200, { ok: true })

  // Saved to the sheet even if the email below fails, so no lead is lost.
  const sheet = saveToSheet(lead)

  // Trim: a key pasted into a dashboard often carries a stray space or newline.
  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) {
    console.error('[contact] RESEND_API_KEY is not set')
    await sheet
    return json(500, { ok: false, error: 'not-configured' })
  }

  const { subject, html, text } = buildEmail(lead)
  const payload: Record<string, unknown> = {
    from: process.env.CONTACT_FROM_EMAIL || DEFAULT_FROM,
    to: [(process.env.CONTACT_TO_EMAIL || DEFAULT_TO).trim().toLowerCase()],
    subject,
    html,
    text,
  }
  if (lead.email) payload.reply_to = lead.email
  if (lead.attachment) {
    payload.attachments = [{ filename: lead.attachment.filename, content: lead.attachment.content }]
  }

  // Runs beside the notification to Shira; its own failures are only logged.
  const extras = chumashExtras(lead, apiKey, request.url)

  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const [mailed] = await Promise.all([extras, sheet])
    if (!res.ok) {
      const detail = await res.text()
      console.error('[contact] Resend rejected the email', res.status, detail)
      // Resend's short error type (e.g. "validation_error", "invalid_api_key") helps diagnose
      // configuration problems from the browser without exposing anything sensitive.
      let reason = 'unknown'
      try {
        reason = String((JSON.parse(detail) as { name?: unknown }).name ?? 'unknown')
      } catch {
        // not JSON
      }
      return json(502, { ok: false, error: 'send-failed', reason, status: res.status })
    }
    return json(200, lead.form === 'chumash' ? { ok: true, mailed } : { ok: true })
  } catch (error) {
    console.error('[contact] Could not reach Resend', error)
    await Promise.all([extras, sheet])
    return json(502, { ok: false, error: 'send-failed' })
  }
}

export function GET(): Response {
  return json(405, { ok: false, error: 'method-not-allowed' })
}
