import { neon } from '@neondatabase/serverless'
import { config } from 'dotenv'

config({ path: '.env.local' })
const sql = neon(process.env.DATABASE_URL!)

/**
 * Smoke check over the seeded database.
 *
 * The point is not that rows exist — it is that the screens have something to
 * show. A dashboard rendering six zeroes is a dead demo, and that failure is
 * invisible until you open the app.
 *
 * Run with: npm run db:check
 */
let failures = 0
async function expect(label: string, query: string, min: number) {
  const rows = (await sql.query(query)) as Record<string, unknown>[]
  const n = Number(Object.values(rows[0] ?? { n: 0 })[0] ?? 0)
  const ok = n >= min
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label.padEnd(34)} ${n}${ok ? '' : ` (expected >= ${min})`}`)
}

async function main() {
  const orgs = (await sql.query(
    `SELECT id, name FROM orgs ORDER BY name`,
  )) as { id: string; name: string }[]

  if (orgs.length < 2) {
    console.error('FAIL  need two orgs to demonstrate tenant isolation')
    process.exit(1)
  }

  for (const o of orgs) {
    console.log(`\n-- ${o.name}`)
    const scope = `org_id = '${o.id}'`
    await expect('overdue invoices', `SELECT count(*) FROM invoices WHERE ${scope} AND status='overdue'`, 1)
    await expect('open/partial due within 7d', `SELECT count(*) FROM invoices WHERE ${scope} AND status IN ('open','partial') AND due_date BETWEEN current_date AND current_date+7`, 1)
    await expect('leases expiring within 60d', `SELECT count(*) FROM leases WHERE ${scope} AND status='active' AND end_date BETWEEN current_date AND current_date+60`, 1)
    await expect('urgent open work orders', `SELECT count(*) FROM maintenance_requests WHERE ${scope} AND status<>'resolved' AND priority IN ('high','emergency')`, 1)
    await expect('vacant units', `SELECT count(*) FROM units WHERE ${scope} AND status='vacant'`, 1)
    await expect('active leases', `SELECT count(*) FROM leases WHERE ${scope} AND status='active'`, 5)
    await expect('vendors', `SELECT count(*) FROM vendors WHERE ${scope}`, 5)
  }

  console.log('\n-- marketplace')
  await expect('published listings', `SELECT count(*) FROM listings WHERE status='published'`, 30)
  await expect('  of which from a vacancy', `SELECT count(*) FROM listings WHERE status='published' AND unit_id IS NOT NULL`, 5)
  await expect('  for sale', `SELECT count(*) FROM listings WHERE status='published' AND kind='sale'`, 10)
  await expect('  for rent', `SELECT count(*) FROM listings WHERE status='published' AND kind='rent'`, 10)
  await expect('distinct cities', `SELECT count(DISTINCT city) FROM listings WHERE status='published'`, 3)
  await expect('enquiries', `SELECT count(*) FROM enquiries`, 20)
  await expect('enquiries with a reply', `SELECT count(DISTINCT enquiry_id) FROM enquiry_messages`, 10)

  console.log('\n-- accounts')
  await expect('tenant linked to a login', `SELECT count(*) FROM tenants WHERE user_id IS NOT NULL`, 1)
  await expect('unverified user (gate demo)', `SELECT count(*) FROM users WHERE trust_level='unverified'`, 1)
  await expect('seller_verified users', `SELECT count(*) FROM users WHERE trust_level='seller_verified'`, 2)
  await expect('rejected verification', `SELECT count(*) FROM verifications WHERE status='rejected'`, 1)

  console.log('\n-- date handling')
  // Dates are built from local components and stored as `date`. Serialising via
  // toISOString() in IST shifts them back a day, which files November's rent
  // under 31 October and makes "billed this month" silently return zero.
  await expect('invoice periods all land on the 1st', `SELECT count(*) FROM invoices WHERE extract(day from period_month) = 1`, 1)
  const offByOne = (await sql.query(
    `SELECT count(*) FROM invoices WHERE extract(day from period_month) <> 1`,
  )) as Record<string, unknown>[]
  const bad = Number(Object.values(offByOne[0])[0])
  console.log(`${bad === 0 ? 'ok  ' : 'FAIL'}  no invoice period is mid-month       ${bad === 0 ? 'clean' : `${bad} shifted`}`)
  if (bad !== 0) failures++
  await expect('current month has invoices', `SELECT count(*) FROM invoices WHERE period_month = date_trunc('month', current_date)::date`, 1)
  await expect('current month has payments', `SELECT count(*) FROM payments WHERE date_trunc('month', paid_on) = date_trunc('month', current_date)`, 1)

  console.log('\n-- integrity')
  await expect('no payment exceeds its invoice', `SELECT count(*) FROM (SELECT i.id FROM invoices i JOIN payments p ON p.invoice_id=i.id GROUP BY i.id, i.amount_due HAVING sum(p.amount) > i.amount_due) x`, 0)
  const crossOrg = (await sql.query(
    `SELECT count(*) FROM units u JOIN properties p ON p.id=u.property_id WHERE u.org_id <> p.org_id`,
  )) as Record<string, unknown>[]
  const leak = Number(Object.values(crossOrg[0])[0])
  console.log(`${leak === 0 ? 'ok  ' : 'FAIL'}  units matching their property org  ${leak === 0 ? 'clean' : `${leak} mismatched`}`)
  if (leak !== 0) failures++

  console.log('')
  if (failures === 0) {
    console.log('all checks passed')
  } else {
    console.log(failures + ' check(s) failed')
    console.log(
      'These assert pristine post-seed demo state; using the app changes it.',
    )
    console.log('Run `npm run db:seed` to restore the demo accounts.')
  }
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
