// Prints the real waitlist signup count from Redis.
// Loads creds from .env, plus an optional pulled Vercel file (.env.vercel.local).
import 'dotenv/config'
import { getRedis, WAITLIST_EMAILS_SET, WAITLIST_LOG_KEY } from '../api/lib/waitlist-shared.mjs'

console.error('debug: URL present =', Boolean(process.env.UPSTASH_REDIS_REST_URL?.trim()))

const redis = getRedis()
if (!redis) {
  console.error('NO_REDIS: UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN missing in .env')
  process.exit(2)
}

const emails = await redis.scard(WAITLIST_EMAILS_SET)
const log = await redis.llen(WAITLIST_LOG_KEY)
console.log(JSON.stringify({ uniqueEmails: emails, logEntries: log }))
