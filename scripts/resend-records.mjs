// Fetches your Resend domain + its required DNS records via the Resend API.
// Reads RESEND_API_KEY from landing-page/.env. Prints only the DNS records
// (which are public) — never the API key.
import 'dotenv/config'

const key = process.env.RESEND_API_KEY
if (!key) {
  console.error('NO_KEY: add RESEND_API_KEY to landing-page/.env, then re-run.')
  process.exit(2)
}
const headers = { Authorization: `Bearer ${key}` }

const list = await fetch('https://api.resend.com/domains', { headers }).then((r) => r.json())
const domains = list?.data ?? list?.domains ?? []
if (!Array.isArray(domains) || domains.length === 0) {
  console.error('No domains found on this Resend account. Response:', JSON.stringify(list))
  process.exit(1)
}

const dom = domains.find((d) => String(d.name).includes('hello')) || domains[0]
console.log(`Domain: ${dom.name}  (id: ${dom.id}, status: ${dom.status}, region: ${dom.region})`)

const detail = await fetch(`https://api.resend.com/domains/${dom.id}`, { headers }).then((r) => r.json())
const records = detail?.records ?? []
console.log('\nRecords:')
for (const r of records) {
  console.log(JSON.stringify({ type: r.type, name: r.name, value: r.value, priority: r.priority, status: r.status }))
}
