import { Redis } from '@upstash/redis'
import crypto from 'node:crypto'

export const WAITLIST_LOG_KEY = 'waitlist:log'
export const WAITLIST_EMAILS_SET = 'waitlist:emails'
export const WAITLIST_UNSUBSCRIBED_SET = 'waitlist:unsubscribed'

export function applyCors(res) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN?.trim()
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin || '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Secret')
}

/** @returns {Redis | null} */
export function getRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim()
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  if (!url || !token) return null
  return new Redis({ url, token })
}

export const PILOT_CAP = 100

/**
 * Self-updating pilot count shown on the bar and in the welcome email:
 * the greater of a seed floor and the (corrected) real unique-signup count, capped at PILOT_CAP.
 * - PILOT_CLAIMED_MANUAL (if set) overrides everything (manual pin).
 * - PILOT_CLAIMED_ADJUST is added to the raw count to correct for invalid/junk
 *   entries that linger in the set (e.g. -4). Defaults to 0.
 * - PILOT_SLOTS_FLOOR sets the floor (default 51) so the number never drops below
 *   the launch baseline, but rises automatically as real signups overtake it.
 * @param {Redis | null} redis
 * @returns {Promise<number>}
 */
export async function getPilotClaimed(redis) {
  const manual = process.env.PILOT_CLAIMED_MANUAL
  if (manual !== undefined && String(manual).trim() !== '') {
    const n = Number.parseInt(String(manual).trim(), 10)
    if (Number.isFinite(n)) return Math.min(PILOT_CAP, Math.max(0, n))
  }

  const floorRaw = Number.parseInt(String(process.env.PILOT_SLOTS_FLOOR ?? '').trim(), 10)
  const floor = Number.isFinite(floorRaw) ? floorRaw : 51

  const adjustRaw = Number.parseInt(String(process.env.PILOT_CLAIMED_ADJUST ?? '').trim(), 10)
  const adjust = Number.isFinite(adjustRaw) ? adjustRaw : 0

  let real = 0
  if (redis) {
    try {
      real = Number(await redis.scard(WAITLIST_EMAILS_SET)) || 0
    } catch {
      real = 0
    }
  }
  return Math.min(PILOT_CAP, Math.max(floor, real + adjust))
}

/** Honest unique signup count for transactional emails (no marketing floor). */
export async function getRealSignupCount(redis) {
  if (!redis) return 0
  try {
    const n = Number(await redis.scard(WAITLIST_EMAILS_SET)) || 0
    return Math.min(PILOT_CAP, Math.max(0, n))
  } catch {
    return 0
  }
}

export function getSiteUrl() {
  const raw = process.env.SITE_URL?.trim() || process.env.VERCEL_URL?.trim() || ''
  if (!raw) return 'https://www.harvested-berlin.de'
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw.replace(/\/$/, '')
  }
  return `https://${raw.replace(/\/$/, '')}`
}

function unsubscribeSecret() {
  return (
    process.env.WAITLIST_UNSUBSCRIBE_SECRET?.trim() ||
    process.env.WAITLIST_ADMIN_SECRET?.trim() ||
    ''
  )
}

/** @param {string} email */
export function createUnsubscribeToken(email) {
  const secret = unsubscribeSecret()
  if (!secret) return ''
  return crypto
    .createHmac('sha256', secret)
    .update(String(email).trim().toLowerCase())
    .digest('hex')
}

/** @param {string} email @param {string} token */
export function verifyUnsubscribeToken(email, token) {
  if (!email || !token) return false
  const expected = createUnsubscribeToken(email)
  if (!expected) return false
  try {
    const a = Buffer.from(expected, 'utf8')
    const b = Buffer.from(String(token).trim(), 'utf8')
    if (a.length !== b.length) return false
    return crypto.timingSafeEqual(a, b)
  } catch {
    return false
  }
}

/** @param {string} email */
export function buildUnsubscribeUrl(email) {
  const base = getSiteUrl()
  const normalized = String(email).trim().toLowerCase()
  const token = createUnsubscribeToken(normalized)
  if (!token) return `${base}/datenschutz.html`
  const qs = new URLSearchParams({ email: normalized, token })
  return `${base}/api/unsubscribe?${qs.toString()}`
}

/**
 * Remove one signup from Redis waitlist storage.
 * @param {Redis} redis
 * @param {string} emailRaw
 */
export async function removeSignupByEmail(redis, emailRaw) {
  const email = String(emailRaw).trim().toLowerCase()
  if (!email) return { removedFromSet: 0, removedFromLog: 0 }

  const removedFromSet = Number(await redis.srem(WAITLIST_EMAILS_SET, email)) || 0
  await redis.sadd(WAITLIST_UNSUBSCRIBED_SET, email)

  const rawRows = await redis.lrange(WAITLIST_LOG_KEY, 0, -1)
  const kept = []
  let removedFromLog = 0
  for (const raw of rawRows) {
    const row = normalizeSignupRow(raw)
    const rowEmail = row?.email?.trim().toLowerCase()
    if (rowEmail === email) {
      removedFromLog += 1
      continue
    }
    kept.push(typeof raw === 'string' ? raw : JSON.stringify(raw))
  }

  if (removedFromLog > 0) {
    await redis.del(WAITLIST_LOG_KEY)
    if (kept.length > 0) {
      await redis.rpush(WAITLIST_LOG_KEY, ...kept)
    }
  }

  return { removedFromSet, removedFromLog }
}

/**
 * @param {import('http').IncomingMessage} req
 * @returns {Promise<Record<string, unknown> | null>}
 */
export async function readRawTextBody(req) {
  if (typeof req.body === 'string') {
    return req.body
  }
  if (Buffer.isBuffer(req.body)) {
    return req.body.toString('utf8')
  }
  const chunks = []
  for await (const chunk of req) {
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export async function readJsonBody(req) {
  if (typeof req.body === 'object' && req.body !== null && !Buffer.isBuffer(req.body)) {
    return /** @type {Record<string, unknown>} */ (req.body)
  }
  const raw = await readRawTextBody(req)
  try {
    return JSON.parse(raw || '{}')
  } catch {
    return null
  }
}

/**
 * Upstash may return each list entry as a string (JSON) or as an already-parsed object.
 * @param {unknown} line
 * @returns {{ email: string, role: string, name: string | null, created_at: string | null } | null}
 */
export function normalizeSignupRow(line) {
  if (line == null) return null
  let o
  if (typeof line === 'object' && !Array.isArray(line)) {
    o = line
  } else if (typeof line === 'string') {
    try {
      o = JSON.parse(line)
    } catch {
      return null
    }
  } else {
    return null
  }
  if (typeof o !== 'object' || o === null) return null
  const email = o.email
  const role = o.role
  if (typeof email !== 'string' || typeof role !== 'string') return null
  const created =
    typeof o.createdAt === 'string'
      ? o.createdAt
      : typeof o.created_at === 'string'
        ? o.created_at
        : null
  const name =
    o.name == null ? null : typeof o.name === 'string' ? o.name : String(o.name)
  return {
    email,
    role,
    name,
    created_at: created,
  }
}

/**
 * @param {Redis} redis
 * @returns {Promise<{ email: string, role: string, name: string | null, created_at: string | null }[]>}
 */
export async function loadSignupsFromRedis(redis) {
  const rows = await redis.lrange(WAITLIST_LOG_KEY, 0, -1)
  return rows
    .map((line) => normalizeSignupRow(line))
    .filter(Boolean)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

/** @param {string | null | undefined} s */
export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
