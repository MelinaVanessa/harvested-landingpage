import {
  applyCors,
  getRedis,
  removeSignupByEmail,
  verifyUnsubscribeToken,
} from './lib/waitlist-shared.mjs'
import { unsubscribeFromAudience } from './lib/email.mjs'

function parseEmailToken(req) {
  const url = new URL(req.url || '/', 'http://localhost')
  const email = url.searchParams.get('email')?.trim().toLowerCase() || ''
  const token = url.searchParams.get('token')?.trim() || ''
  return { email, token }
}

function htmlPage(title, body) {
  return `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <style>
      body { font-family: system-ui, sans-serif; background: #fcfaf7; color: #0d1a15; max-width: 32rem; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.55; }
      a { color: #4a5d4e; }
    </style>
  </head>
  <body>
    <p><a href="/">Zur Startseite</a></p>
    <h1>${title}</h1>
    ${body}
  </body>
</html>`
}

async function processUnsubscribe(email) {
  const redis = getRedis()
  let removed = { removedFromSet: 0, removedFromLog: 0 }
  if (redis) {
    removed = await removeSignupByEmail(redis, email)
  }
  try {
    await unsubscribeFromAudience(email)
  } catch (err) {
    console.error('audience unsubscribe failed', err)
  }
  return removed
}

export default async function handler(req, res) {
  applyCors(res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  const { email, token } = parseEmailToken(req)
  if (!email || !verifyUnsubscribeToken(email, token)) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(
      htmlPage(
        'Abmeldung fehlgeschlagen',
        '<p>Der Abmelde-Link ist ungültig oder abgelaufen. Bitte schreibe an <a href="mailto:hallo@harvested-berlin.de">hallo@harvested-berlin.de</a>.</p>',
      ),
    )
    return
  }

  await processUnsubscribe(email)

  if (req.method === 'POST') {
    res.statusCode = 200
    res.end()
    return
  }

  res.statusCode = 200
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(
    htmlPage(
      'Abmeldung bestätigt',
      `<p>Du wurdest von E-Mail-Updates zu Harvested abgemeldet. Es kann einen Moment dauern, bis dies überall wirksam ist.</p>
       <p>Du kannst dich jederzeit erneut auf der Startseite anmelden.</p>`,
    ),
  )
}
