// Triggers Resend domain verification and prints the per-record status.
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

await fetch(`https://api.resend.com/domains/${dom.id}/verify`, { method: 'POST', headers }).then((r) => r.json())

const d = await fetch(`https://api.resend.com/domains/${dom.id}`, { headers }).then((r) => r.json())
console.log(`Domain ${d.name} status: ${d.status}`)
for (const r of d.records ?? []) {
  console.log(`  [${r.status}] ${r.type} ${r.name}`)
}
