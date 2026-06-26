import { applyCors, getRedis, getPilotClaimed, PILOT_CAP } from './lib/waitlist-shared.mjs'

export default async function handler(req, res) {
  applyCors(res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  const claimed = await getPilotClaimed(getRedis())
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
  res.end(JSON.stringify({ cap: PILOT_CAP, claimed, configured: true, remaining: PILOT_CAP - claimed }))
}
