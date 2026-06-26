// Email sending via Resend (https://resend.com).
// Welcome email on signup + Resend Audience for later broadcasts (with unsubscribe support).

import {
  buildUnsubscribeUrl,
  escapeHtml,
  getPilotClaimed,
  getRedis,
  getSiteUrl,
  PILOT_CAP,
} from './waitlist-shared.mjs'

const RESEND_API = 'https://api.resend.com'
const DEFAULT_FROM = 'Harvested-Berlin <hallo@hello.harvested-berlin.de>'
const CONTACT_EMAIL = 'hallo@harvested-berlin.de'

function resendKey() {
  return process.env.RESEND_API_KEY?.trim() || ''
}

function fromAddress() {
  return process.env.RESEND_FROM?.trim() || DEFAULT_FROM
}

export function isEmailConfigured() {
  return Boolean(resendKey())
}

function splitName(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') || '' }
}

function replyToAddress() {
  return process.env.RESEND_REPLY_TO?.trim() || CONTACT_EMAIL
}

function complianceFooter(unsubscribeUrl) {
  const site = getSiteUrl()
  const privacy = `${site}/datenschutz.html`
  const imprint = `${site}/impressum.html`
  const lk = 'color:#566b3a;'

  return {
    html: `
    <p style="margin:0 0 12px;font-size:12px;line-height:1.65;color:rgba(28,36,25,0.72);">
      Du erhältst diese E-Mail, weil du dich für Updates auf
      <a href="${site}" style="${lk}">harvested-berlin.de</a> angemeldet hast.
      You are receiving this email because you signed up for updates at
      <a href="${site}" style="${lk}">harvested-berlin.de</a>.
    </p>
    <p style="margin:0 0 12px;font-size:12px;line-height:1.65;color:rgba(28,36,25,0.72);">
      <a href="${escapeHtml(unsubscribeUrl)}" style="${lk}">Abmelden / Unsubscribe</a>
      &nbsp;·&nbsp;
      <a href="${privacy}" style="${lk}">Datenschutz / Privacy</a>
      &nbsp;·&nbsp;
      <a href="${imprint}" style="${lk}">Impressum / Imprint</a>
    </p>
    <p style="margin:0;font-size:12px;line-height:1.65;color:rgba(28,36,25,0.72);">
      <strong>Melina Vanessa Mann</strong> · Harvested-Berlin<br/>
      Friedrichstraße 155, 10117 Berlin, Deutschland / Germany<br/>
      <a href="mailto:${CONTACT_EMAIL}" style="${lk}">${CONTACT_EMAIL}</a>
    </p>`,
    text: `Du erhältst diese E-Mail, weil du dich für Updates auf ${site} angemeldet hast.
You are receiving this email because you signed up for updates at ${site}.

Abmelden / Unsubscribe: ${unsubscribeUrl}
Datenschutz / Privacy: ${privacy}
Impressum / Imprint: ${imprint}

Melina Vanessa Mann · Harvested-Berlin
Friedrichstraße 155, 10117 Berlin, Deutschland / Germany
${CONTACT_EMAIL}`,
  }
}

function welcomeContent(claimed, firstName, unsubscribeUrl) {
  const p = 'margin:0 0 16px;font-size:15px;line-height:1.6;'
  const lk = 'color:#566b3a;'
  const wa = 'https://chat.whatsapp.com/LrhtVnPfwPr3yfQC7iad1c'
  const hr = '<hr style="border:none;border-top:1px solid rgba(86,107,58,0.15);margin:24px 0;"/>'
  const footer = complianceFooter(unsubscribeUrl)
  const greetingHtml = firstName ? `Hallo ${escapeHtml(firstName)},` : 'Hallo,'
  const greetingText = firstName ? `Hallo ${firstName},` : 'Hallo,'

  const wrap = (inner) => `<!doctype html>
<html lang="de">
  <body style="margin:0;padding:0;background:#f4f1ea;">
    <div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c2419;">
      <div style="background:#ffffff;border-radius:16px;padding:32px;border:1px solid rgba(86,107,58,0.15);">
        ${inner}
      </div>
    </div>
  </body>
</html>`

  const inner = `
    <p style="margin:0 0 18px;font-size:13px;color:rgba(28,36,25,0.55);">[Eng below 👇]</p>

    <p style="margin:0 0 4px;font-size:15px;line-height:1.6;">${greetingHtml}</p>
    <p style="${p}">schön, dass du dabei bist!</p>
    <p style="${p}">Ich bin Melina, Gründerin von Harvested. Mit deiner Anmeldung sind aktuell <strong>${claimed} von 100 Plätzen</strong> in der Pilotphase in Berlin-Brandenburg vergeben.</p>
    <p style="${p}">Wir bauen eine Plattform, um Gartenüberschuss in der Nachbarschaft zu teilen und gemeinsam zu ernten. Die Testphase startet, sobald genug Menschen dabei sind.</p>
    <p style="${p}">Wenn du möchtest, kannst du zusätzlich unserer freiwilligen WhatsApp-Community beitreten:<br/><a href="${wa}" style="${lk}">${wa}</a></p>
    <p style="${p}">Fragen oder Feedback? Antworte einfach auf diese E-Mail.</p>
    <p style="${p}">Beste Grüße,<br/>Melina</p>

    ${hr}

    <p style="margin:0 0 4px;font-size:15px;line-height:1.6;">${greetingHtml}</p>
    <p style="${p}">Great to have you on board!</p>
    <p style="${p}">I'm Melina, founder of Harvested. With your sign-up, <strong>${claimed} of 100 pilot spots</strong> in Berlin-Brandenburg are now taken.</p>
    <p style="${p}">We are building a platform to share garden surpluses and harvest together in your neighborhood. The pilot starts once enough people have joined.</p>
    <p style="${p}">If you like, you can also join our optional WhatsApp community for quick updates (completely voluntary):<br/><a href="${wa}" style="${lk}">${wa}</a></p>
    <p style="${p}">Questions or feedback? Just reply to this email.</p>
    <p style="${p}">Best regards,<br/>Melina</p>

    ${hr}
    ${footer.html}`

  const text = `[Eng below]

${greetingText}

schön, dass du dabei bist!

Ich bin Melina, Gründerin von Harvested. Mit deiner Anmeldung sind aktuell ${claimed} von 100 Plätzen in der Pilotphase in Berlin-Brandenburg vergeben.

Wir bauen eine Plattform, um Gartenüberschuss in der Nachbarschaft zu teilen und gemeinsam zu ernten. Die Testphase startet, sobald genug Menschen dabei sind.

Wenn du möchtest, kannst du zusätzlich unserer freiwilligen WhatsApp-Community beitreten:
${wa}

Fragen oder Feedback? Antworte einfach auf diese E-Mail.

Beste Grüße,
Melina

----------------------------------------

${greetingText}

Great to have you on board!

I'm Melina, founder of Harvested. With your sign-up, ${claimed} of 100 pilot spots in Berlin-Brandenburg are now taken.

We are building a platform to share garden surpluses and harvest together in your neighborhood. The pilot starts once enough people have joined.

If you like, you can also join our optional WhatsApp community for quick updates (completely voluntary):
${wa}

Questions or feedback? Just reply to this email.

Best regards,
Melina

----------------------------------------
${footer.text}`

  return {
    subject: 'Willkommen bei Harvested 🌱 / Welcome to Harvested',
    html: wrap(inner),
    text,
  }
}

/** Same count as the live pilot progress bar on the website. */
async function resolveWelcomeClaimed(redis, override) {
  if (typeof override === 'number' && Number.isFinite(override)) {
    return Math.min(PILOT_CAP, override)
  }
  return getPilotClaimed(redis)
}

/**
 * @param {{ email: string, name?: string, locale?: 'de' | 'en', claimed?: number }} args
 */
export async function sendWelcomeEmail({ email, name, locale = 'de', claimed: claimedOverride }) {
  const key = resendKey()
  if (!key) return { skipped: true }

  const normalized = String(email).trim().toLowerCase()
  const { firstName } = splitName(name)
  const redis = getRedis()
  const claimed = await resolveWelcomeClaimed(redis, claimedOverride)
  const unsubscribeUrl = buildUnsubscribeUrl(normalized)
  const { subject, html, text } = welcomeContent(claimed, firstName, unsubscribeUrl)
  const replyTo = replyToAddress()

  const res = await fetch(`${RESEND_API}/emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddress(),
      to: [normalized],
      reply_to: replyTo,
      subject,
      html,
      text,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>, <mailto:${replyTo}?subject=Abmeldung>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }),
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Resend send failed: ${res.status} ${detail}`)
  }
  return { sent: true }
}

/**
 * @param {{ email: string, name?: string }} args
 */
export async function addToAudience({ email, name }) {
  const key = resendKey()
  const audienceId = process.env.RESEND_AUDIENCE_ID?.trim()
  if (!key || !audienceId) return { skipped: true }

  const { firstName, lastName } = splitName(name)
  const res = await fetch(`${RESEND_API}/audiences/${audienceId}/contacts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: String(email).trim().toLowerCase(),
      first_name: firstName,
      last_name: lastName,
      unsubscribed: false,
    }),
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Resend audience add failed: ${res.status} ${detail}`)
  }
  return { added: true }
}

/** Mark contact unsubscribed in Resend Audience (for one-click / link unsubscribe). */
export async function unsubscribeFromAudience(email) {
  const key = resendKey()
  const audienceId = process.env.RESEND_AUDIENCE_ID?.trim()
  if (!key || !audienceId) return { skipped: true }

  const normalized = String(email).trim().toLowerCase()
  const res = await fetch(`${RESEND_API}/audiences/${audienceId}/contacts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: normalized,
      unsubscribed: true,
    }),
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Resend audience unsubscribe failed: ${res.status} ${detail}`)
  }
  return { unsubscribed: true }
}
