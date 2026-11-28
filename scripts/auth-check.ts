import { neon } from '@neondatabase/serverless'
import { config } from 'dotenv'
import { SignJWT } from 'jose'
import { hashPassword, verifyPassword } from '../lib/password'
import { SESSION_COOKIE, signSession, verifySessionToken } from '../lib/jwt'

config({ path: '.env.local' })
const sql = neon(process.env.DATABASE_URL!)
const BASE = process.env.CHECK_BASE_URL ?? 'http://localhost:3000'

let failed = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
}

/** Follow no redirects: we want to assert on the redirect itself. */
async function get(path: string, cookie?: string) {
  const res = await fetch(`${BASE}${path}`, {
    redirect: 'manual',
    headers: cookie ? { cookie } : {},
  })
  return { status: res.status, location: res.headers.get('location') ?? '' }
}

async function main() {
  console.log('-- password hashing')
  const hash = await hashPassword('correct horse battery staple')
  check('correct password verifies', await verifyPassword('correct horse battery staple', hash))
  check('wrong password rejected', !(await verifyPassword('Correct horse battery staple', hash)))
  check('empty password rejected', !(await verifyPassword('', hash)))
  check('malformed hash rejected', !(await verifyPassword('x', 'not-a-hash')))
  check('bcrypt-shaped hash rejected', !(await verifyPassword('x', '$2b$10$abcdefghijklmnopqrstuv')))
  const h2 = await hashPassword('correct horse battery staple')
  check('salts differ between hashes', hash !== h2)

  console.log('\n-- seeded credentials')
  const [seeded] = (await sql`
    SELECT password_hash FROM users WHERE email = 'landlord@keyhold.in'
  `) as { password_hash: string }[]
  check('seed hash exists', !!seeded)
  check("demo password 'demo1234' verifies", await verifyPassword('demo1234', seeded.password_hash))
  check('a near-miss does not', !(await verifyPassword('demo1233', seeded.password_hash)))

  console.log('\n-- session tokens')
  const claims = { sub: 'u1', email: 'a@b.in', name: 'A', trust: 'id_verified' as const }
  const token = await signSession(claims)
  check('round-trips', (await verifySessionToken(token))?.sub === 'u1')
  check('tampered payload rejected', (await verifySessionToken(token.slice(0, -3) + 'aaa')) === null)
  check('garbage rejected', (await verifySessionToken('nonsense')) === null)

  // A token signed with a different key must not be accepted.
  const forged = await new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('attacker')
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode('x'.repeat(48)))
  check('foreign-key token rejected', (await verifySessionToken(forged)) === null)

  // alg:none must not be honoured.
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify({ sub: 'attacker', exp: 9e9 })).toString('base64url')
  check('alg:none rejected', (await verifySessionToken(`${header}.${body}.`)) === null)

  const expired = await new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('u1')
    .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(new TextEncoder().encode(process.env.SESSION_SECRET!))
  check('expired token rejected', (await verifySessionToken(expired)) === null)

  console.log('\n-- route protection (live server)')
  const probe = await get('/login').catch(() => null)
  if (!probe) {
    console.log('skip  dev server not reachable at ' + BASE)
    process.exit(failed === 0 ? 0 : 1)
  }
  check('/login is public', probe.status === 200, `got ${probe.status}`)

  const anon = await get('/dashboard')
  check('/dashboard redirects when signed out', anon.status === 307 || anon.status === 302, `got ${anon.status}`)
  check('  …and sends you to /login', anon.location.includes('/login'), anon.location)

  const tampered = await get('/dashboard', `${SESSION_COOKIE}=${forged}`)
  check('foreign-key cookie is refused', tampered.location.includes('/login'), `got ${tampered.status} ${tampered.location}`)

  const [landlord] = (await sql`
    SELECT u.id, u.email, u.full_name, u.trust_level, m.org_id, m.role
    FROM users u JOIN org_members m ON m.user_id = u.id
    WHERE u.email = 'landlord@keyhold.in'
  `) as Record<string, string>[]

  const good = await signSession({
    sub: landlord.id,
    email: landlord.email,
    name: landlord.full_name,
    trust: landlord.trust_level as 'seller_verified',
    orgId: landlord.org_id,
    role: landlord.role as 'owner',
  })
  const authed = await get('/dashboard', `${SESSION_COOKIE}=${good}`)
  check('valid session reaches /dashboard', authed.status === 200, `got ${authed.status} ${authed.location}`)

  const publicListings = await get('/listings')
  check('/listings is public', publicListings.status === 200, `got ${publicListings.status}`)

  console.log('\n-- contact gate')
  const [sample] = (await sql`
    SELECT l.id, u.email, u.phone
    FROM listings l JOIN users u ON u.id = l.owner_user_id
    WHERE l.status = 'published' AND u.phone IS NOT NULL
    LIMIT 1
  `) as { id: string; email: string; phone: string }[]

  // Contact details must be omitted server-side for unverified viewers, not
  // hidden with CSS — otherwise they sit in the page source for anyone curious
  // enough to open devtools, and the whole verification gate is theatre.
  const anonHtml = await fetch(`${BASE}/listings/${sample.id}`).then((r) => r.text())
  check('owner email absent when signed out', !anonHtml.includes(sample.email))
  check('owner phone absent when signed out', !anonHtml.includes(sample.phone))
  check('gate is shown instead', anonHtml.includes('Contact details are protected'))

  const verifiedHtml = await fetch(`${BASE}/listings/${sample.id}`, {
    headers: { cookie: `${SESSION_COOKIE}=${good}` },
  }).then((r) => r.text())
  check('owner email present once verified', verifiedHtml.includes(sample.email))

  console.log(failed === 0 ? '\nall auth checks passed' : `\n${failed} check(s) failed`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
