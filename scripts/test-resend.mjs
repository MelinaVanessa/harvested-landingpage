// One-off check that RESEND_API_KEY works and the welcome template renders.
// Reads the key from landing-page/.env (git-ignored) — never hardcode it here.
//
// Usage (from the landing-page folder):
//   node scripts/test-resend.mjs               → sends to the default address below
//   node scripts/test-resend.mjs you@email.com → sends to a specific address
//
// Requires RESEND_API_KEY in .env. For the live pilot count (same as the website bar),
// also set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.
import 'dotenv/config'
import { getPilotClaimed, getRedis, getSiteUrl } from '../api/lib/waitlist-shared.mjs'
import { sendWelcomeEmail } from '../api/lib/email.mjs'

const to = process.argv[2] || 'melina_vanessa.mann@web.de'

if (!process.env.RESEND_API_KEY) {
  console.error('RESEND_API_KEY is missing. Add it to landing-page/.env, then re-run.')
  process.exit(1)
}

/** Same source as the website progress bar: GET /api/waitlist-pilot-capacity */
async function fetchLivePilotClaimed() {
  const site = getSiteUrl()
  try {
    const res = await fetch(`${site}/api/waitlist-pilot-capacity`, {
      headers: { Accept: 'application/json' },
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && typeof data.claimed === 'number') {
      return data.claimed
    }
  } catch (err) {
    console.warn('Could not fetch live count from site API, falling back to Redis:', err?.message || err)
  }
  return getPilotClaimed(getRedis())
}

try {
  const claimed = await fetchLivePilotClaimed()
  console.log(`Using live pilot count (same as website bar): ${claimed} / 100`)
  const result = await sendWelcomeEmail({ email: to, name: 'Melina', locale: 'de', claimed })
  console.log('Resend result:', result)
  console.log(`Welcome email sent to ${to}. Check the inbox (and spam folder).`)
} catch (err) {
  console.error('Send failed:', err?.message || err)
  process.exit(1)
}
