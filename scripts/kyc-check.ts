import { neon } from '@neondatabase/serverless'
import { config } from 'dotenv'
import { SESSION_COOKIE, signSession } from '../lib/jwt'
import {
  mockProviderDecision,
  validateAadhaar,
  validateDocument,
  verhoeffChecksum,
} from '../lib/verification'
import type { TrustLevel } from '../lib/types'

config({ path: '.env.local' })
const sql = neon(process.env.DATABASE_URL!)
const BASE = process.env.CHECK_BASE_URL ?? 'http://localhost:3000'

let failed = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
}

/** Build a Verhoeff-valid Aadhaar whose last digit is / is not zero. */
function aadhaar(endingZero: boolean): string {
  for (let i = 0; i < 500; i++) {
    let payload = String(2 + (i % 8))
    for (let k = 0; k < 10; k++) payload += Math.floor(Math.random() * 10)
    const full = payload + verhoeffChecksum(payload)
    if (full.endsWith('0') === endingZero) return full
  }
  throw new Error('could not generate')
}

async function cookieFor(email: string) {
  const [u] = (await sql`
    SELECT id, email, full_name, trust_level FROM users WHERE email = ${email}
  `) as { id: string; email: string; full_name: string; trust_level: TrustLevel }[]
  const token = await signSession({
    sub: u.id,
    email: u.email,
    name: u.full_name,
    trust: u.trust_level,
  })
  return { user: u, cookie: `${SESSION_COOKIE}=${token}` }
}

async function main() {
  console.log('-- document validation')
  const good = aadhaar(false)
  check('generated Aadhaar passes', validateAadhaar(good).ok, good)
  const typo = good.slice(0, 4) + ((Number(good[4]) + 1) % 10) + good.slice(5)
  check('single-digit typo rejected', !validateAadhaar(typo).ok)
  check('all-ones rejected', !validateAadhaar('111111111111').ok)
  check('PAN holder type enforced', !validateDocument('pan', 'ABCDE1234F').ok)
  check('valid PAN accepted', validateDocument('pan', 'ABCPE1234F').ok)
  check('valid DL accepted', validateDocument('dl', 'KA0120200001234').ok)
  check('papers reference accepted', validateDocument('property_papers', 'KA/BLR/2019/0045123').ok)

  console.log('\n-- mock provider verdicts')
  check(
    'Aadhaar ending in 0 is rejected (demo unhappy path)',
    mockProviderDecision('aadhaar', aadhaar(true)).status === 'rejected',
  )
  check(
    'Aadhaar not ending in 0 is verified',
    mockProviderDecision('aadhaar', good).status === 'verified',
  )
  check(
    'papers starting with X are rejected',
    mockProviderDecision('property_papers', 'XYZ/123/456').status === 'rejected',
  )

  console.log('\n-- privacy: what actually reaches the database')
  const cols = (await sql`
    SELECT column_name FROM information_schema.columns
    WHERE table_name = 'verifications'
  `) as { column_name: string }[]
  const names = cols.map((c) => c.column_name)
  check('no column stores a full number', !names.includes('number') && !names.includes('document_number'), names.join(', '))

  const stored = (await sql`
    SELECT last4, number_hash FROM verifications LIMIT 200
  `) as { last4: string; number_hash: string }[]
  check('every last4 is at most 4 chars', stored.every((r) => r.last4.length <= 4))
  check('no stored hash looks like a 12-digit number', stored.every((r) => !/^\d{12}$/.test(r.number_hash)))

  console.log('\n-- live page')
  const probe = await fetch(`${BASE}/login`, { redirect: 'manual' }).catch(() => null)
  if (!probe) {
    console.log('skip  dev server not reachable at ' + BASE)
    process.exit(failed === 0 ? 0 : 1)
  }

  const anon = await fetch(`${BASE}/me/verification`, { redirect: 'manual' })
  check('verification page requires sign-in', anon.status === 307 || anon.status === 302, `got ${anon.status}`)

  const unverified = await cookieFor('new@keyhold.in')
  check('demo unverified user is unverified', unverified.user.trust_level === 'unverified', unverified.user.trust_level)

  const html = await fetch(`${BASE}/me/verification`, {
    headers: { cookie: unverified.cookie },
  }).then((r) => r.text())
  check('wizard renders step 1', html.includes('Prove your identity'))
  check('wizard renders step 2', html.includes('Property papers'))
  check('step 2 is gated behind step 1', html.includes('Complete step 1 first'))
  check('previous rejection is surfaced', html.includes('rejected'))
  check('demo disclaimer present', html.includes('No real KYC provider is contacted'))

  const verified = await cookieFor('buyer@keyhold.in')
  const vHtml = await fetch(`${BASE}/me/verification`, {
    headers: { cookie: verified.cookie },
  }).then((r) => r.text())
  check('verified user sees masked number', /XXXX XXXX \d{4}/.test(vHtml))
  check('verified user can reach step 2', !vHtml.includes('Complete step 1 first'))

  console.log('')
  if (failed === 0) {
    console.log('all KYC checks passed')
  } else {
    console.log(failed + ' check(s) failed')
    console.log(
      'These assert pristine post-seed demo state; using the app changes it.',
    )
    console.log('Run `npm run db:seed` to restore the demo accounts.')
  }
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
