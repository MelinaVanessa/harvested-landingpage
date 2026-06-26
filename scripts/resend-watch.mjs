// Polls Resend domain verification once a minute and exits when it resolves.
// Reads RESEND_API_KEY from landing-page/.env.
import 'dotenv/config'

const key = process.env.RESEND_API_KEY
if (!key) {
  console.error('NO_KEY: add RESEND_API_KEY to landing-page/.env, then re-run.')
  process.exit(2)
}
const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }

const list = await fetch('https://api.resend.com/domains', { headers }).then((r) => r.json())
const domains = list?.data ?? list?.domains ?? []
const dom = domains.find((d) => String(d.name).includes('hello')) || domains[0]
if (!dom) {
  console.error('No domain found.')
  process.exit(1)
}

const MAX_MINUTES = 90
for (let i = 0; i < MAX_MINUTES; i++) {
  await fetch(`https://api.resend.com/domains/${dom.id}/verify`, { method: 'POST', headers }).catch(() => {})
  const d = await fetch(`https://api.resend.com/domains/${dom.id}`, { headers }).then((r) => r.json())
  console.log(`[${new Date().toISOString()}] status=${d.status}`)
  if (d.status === 'verified') {
    console.log('DOMAIN_VERIFIED')
    process.exit(0)
  }
  if (d.status === 'failure' || d.status === 'failed') {
    console.log('DOMAIN_FAILED')
    process.exit(1)
  }
  await new Promise((r) => setTimeout(r, 60000))
}
console.log('TIMEOUT_STILL_PENDING')
