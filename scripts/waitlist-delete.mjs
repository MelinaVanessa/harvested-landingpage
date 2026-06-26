/**
 * Remove waitlist signups from production (or any SITE_URL deployment).
 *
 * Usage:
 *   node scripts/waitlist-delete.mjs deploy-check@example.com test@example.com
 *
 * Requires WAITLIST_ADMIN_SECRET (same value as on Vercel).
 * Optional: SITE_URL (defaults to https://www.harvested-berlin.de)
 */
import 'dotenv/config'
import { getSiteUrl } from '../api/lib/waitlist-shared.mjs'

const emails = process.argv.slice(2).map((e) => e.trim().toLowerCase()).filter(Boolean)
if (emails.length === 0) {
  console.error('Usage: node scripts/waitlist-delete.mjs <email> [email...]')
  process.exit(1)
}

const adminSecret = process.env.WAITLIST_ADMIN_SECRET?.trim()
if (!adminSecret) {
  console.error('WAITLIST_ADMIN_SECRET is missing. Set it in .env or the shell, then re-run.')
  process.exit(1)
}

const site = getSiteUrl()
const url = `${site}/api/waitlist-delete`

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Admin-Secret': adminSecret,
  },
  body: JSON.stringify({ emails }),
})

const body = await res.json().catch(() => ({}))
console.log(`${res.status} ${url}`)
console.log(JSON.stringify(body, null, 2))

if (!res.ok) {
  process.exit(1)
}
