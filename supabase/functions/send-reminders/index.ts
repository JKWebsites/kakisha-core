// Daily deadline reminders as push notifications. Called every morning by pg_cron.
// Needs the secret FCM_SERVICE_ACCOUNT (Firebase service-account JSON). Runs once per day.
import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const sa = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT') ?? '{}')

const MONTHS = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ']
const dayNumber = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86_400_000)
// Days until the deadline, as on the cards: 1 = tomorrow, 0 = due today.
const REMIND_AT = new Set([7, 3, 2, 1, 0])

const b64 = (data: string | ArrayBuffer) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data)
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function accessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  )
  const pem = String(sa.private_key).replace(/-----[^-]+-----|\s/g, '')
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claim}`))
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${head}.${claim}.${b64(sig)}`,
    }),
  })
  const json = await res.json()
  if (!json.access_token) throw new Error('FCM auth failed: ' + JSON.stringify(json))
  return json.access_token
}

Deno.serve(async (req) => {
  if (!sa.private_key) return new Response('FCM_SERVICE_ACCOUNT is not set', { status: 500 })
  const test = new URL(req.url).searchParams.get('test') // ?test=<user id>: one test push, no lock

  // today in Tbilisi
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tbilisi' }).format(new Date())

  if (!test) {
    const { data: lock } = await db.from('reminder_runs').insert({ day: today }).select()
    if (!lock?.length) return Response.json({ skipped: 'already ran today' })
  }

  const [{ data: orders }, { data: bosses }, { data: tokens }] = await Promise.all([
    db.from('orders').select('id, name, deadline, assigned_to').not('status', 'in', '(shipped,cancelled,problem)').not('deadline', 'is', null),
    db.from('profiles').select('id').in('role', ['manager', 'developer']),
    db.from('push_tokens').select('token, user_id'),
  ])

  // user id -> reminder lines
  const lines = new Map<string, { late: number; text: string; order_id?: string }[]>()
  for (const o of orders ?? []) {
    const away = dayNumber(o.deadline) - dayNumber(today)
    if (away >= 0 && !REMIND_AT.has(away)) continue
    const [, m, d] = o.deadline.split('-').map(Number)
    const text =
      away < 0
        ? `${o.name} — ${-away} დღით გადაცილებულია`
        : away === 0
          ? `${o.name} — ვადა დღეს`
          : `${o.name} — დარჩა ${away} დღე (${d} ${MONTHS[m - 1]})`
    const who = new Set<string>((bosses ?? []).map((b) => b.id))
    if (o.assigned_to) who.add(o.assigned_to)
    for (const id of who) lines.set(id, [...(lines.get(id) ?? []), { late: away, text, order_id: o.id }])
  }

  if (test) lines.set(test, [{ late: 0, text: 'სატესტო შეტყობინება' }])

  // in-app list: one row per order and person (not for test pushes)
  if (!test) {
    const rows = [...lines].flatMap(([user_id, items]) =>
      items.map((x) => ({ user_id, order_id: x.order_id, title: 'შეხსენება', body: x.text })),
    )
    if (rows.length) await db.from('notifications').insert(rows)
    const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString()
    await db.from('notifications').delete().lt('read_at', monthAgo)
  }

  const bearer = await accessToken()
  let sent = 0
  const dead: string[] = []
  const errors: string[] = []
  for (const t of tokens ?? []) {
    const mine = lines.get(t.user_id)
    if (!mine || (test && t.user_id !== test)) continue
    mine.sort((a, b) => a.late - b.late)
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: t.token,
          notification: {
            title: mine.length === 1 ? 'შეხსენება' : `შეხსენება: ${mine.length} შეკვეთა`,
            body: mine.map((x) => x.text).join('\n'),
          },
          android: { notification: { channel_id: 'reminders' } },
        },
      }),
    })
    if (res.ok) sent++
    else {
      if (res.status === 404) dead.push(t.token)
      errors.push(`${res.status} ${(await res.text()).slice(0, 300)}`)
    }
  }
  if (dead.length) await db.from('push_tokens').delete().in('token', dead)
  return Response.json({ today, users: lines.size, sent, removed: dead.length, errors })
})
