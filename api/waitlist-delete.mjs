import { unsubscribeFromAudience } from './lib/email.mjs'
import {
  applyCors,
  getRedis,
  readJsonBody,
  removeSignupByEmail,
  WAITLIST_EMAILS_SET,
} from './lib/waitlist-shared.mjs'

function adminOk(req, adminSecret) {
  if (!adminSecret) return false
  const h = req.headers['x-admin-secret']
  return typeof h === 'string' && h === adminSecret
}

/**
 * Admin-only: delete one or more signups by email.
 * POST { emails: string[] } with header X-Admin-Secret.
 */
export default async function handler(req, res) {
  applyCors(res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  const adminSecret = process.env.WAITLIST_ADMIN_SECRET?.trim()
  if (!adminSecret) {
    res.statusCode = 503
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'WAITLIST_ADMIN_SECRET is not set on the server' }))
    return
  }

  if (!adminOk(req, adminSecret)) {
    res.statusCode = 401
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Unauthorized' }))
    return
  }

  const redis = getRedis()
  if (!redis) {
    res.statusCode = 503
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Waitlist storage not configured.' }))
    return
  }

  const payload = await readJsonBody(req)
  const list = payload && Array.isArray(payload.emails) ? payload.emails : null
  if (!list || list.length === 0) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Provide { emails: string[] }' }))
    return
  }

  const targets = [
    ...new Set(
      list
        .filter((e) => typeof e === 'string')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ]

  try {
    let removedFromSet = 0
    let removedFromLog = 0
    for (const email of targets) {
      const result = await removeSignupByEmail(redis, email)
      removedFromSet += result.removedFromSet
      removedFromLog += result.removedFromLog
      try {
        await unsubscribeFromAudience(email)
      } catch (err) {
        console.error('audience unsubscribe failed', email, err)
      }
    }

    const remaining = Number(await redis.scard(WAITLIST_EMAILS_SET)) || 0

    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(
      JSON.stringify({
        requested: targets,
        removedFromSet,
        removedFromLog,
        remaining,
      }),
    )
  } catch (err) {
    console.error(err)
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Could not delete signups' }))
  }
}
