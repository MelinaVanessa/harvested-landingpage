// One-time backfill: add all existing waitlist signups to the Resend Audience
// so they receive broadcast/update emails.
//
// Reads RESEND_API_KEY from landing-page/.env (git-ignored).
// Pass the admin secret and (optionally) audience id + base url via env or args:
//   $env:WAITLIST_ADMIN_SECRET="..."; node scripts/backfill-audience.mjs
//   node scripts/backfill-audience.mjs <adminSecret> <audienceId>
import 'dotenv/config'

const RESEND_API = 'https://api.resend.com'
const key = process.env.RESEND_API_KEY?.trim()
const adminSecret = (process.argv[2] || process.env.WAITLIST_ADMIN_SECRET || '').trim()
const audienceId = (process.argv[3] || process.env.RESEND_AUDIENCE_ID || '').trim()
const baseUrl = (process.env.SITE_URL || 'https://www.harvested-berlin.de').replace(/\/$/, '')

if (!key) {
  console.error('RESEND_API_KEY missing in .env')
  process.exit(1)
}
if (!adminSecret) {
  console.error('Admin secret missing. Pass as arg or set WAITLIST_ADMIN_SECRET.')
  process.exit(1)
}
if (!audienceId) {
  console.error('Audience id missing. Pass as 2nd arg or set RESEND_AUDIENCE_ID.')
  process.exit(1)
}

function splitName(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') || '' }
}

const res = await fetch(`${baseUrl}/api/waitlist-signups`, {
  headers: { 'X-Admin-Secret': adminSecret },
})
if (!res.ok) {
  console.error(`Could not load signups: ${res.status} ${await res.text().catch(() => '')}`)
  process.exit(1)
}
const { signups } = await res.json()
console.log(`Loaded ${signups.length} signups. Adding to audience ${audienceId}...`)

let added = 0
let failed = 0
for (const s of signups) {
  const { firstName, lastName } = splitName(s.name)
  try {
    const r = await fetch(`${RESEND_API}/audiences/${audienceId}/contacts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: s.email, first_name: firstName, last_name: lastName, unsubscribed: false }),
    })
    if (r.ok) {
      added += 1
    } else {
      failed += 1
      console.warn(`  ${s.email}: ${r.status} ${await r.text().catch(() => '')}`)
    }
  } catch (err) {
    failed += 1
    console.warn(`  ${s.email}: ${err?.message || err}`)
  }
}

console.log(`Done. Added/updated: ${added}, failed: ${failed}`)
