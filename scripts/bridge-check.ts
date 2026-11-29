import { randomUUID } from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import { config } from 'dotenv'
import { executeConversion, findConvertibleEnquiry } from '../lib/repos/bridges'

config({ path: '.env.local' })
const sql = neon(process.env.DATABASE_URL!)

/**
 * Exercises the enquiry → lease bridge against the real database, then rolls
 * its own changes back by id so the seeded demo data is left as it was.
 */
let failed = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
}

async function main() {
  const [org] = (await sql`
    SELECT id FROM orgs WHERE slug = 'sharma-properties'
  `) as { id: string }[]

  const [owner] = (await sql`
    SELECT id FROM users WHERE email = 'landlord@keyhold.in'
  `) as { id: string }[]

  const [buyer] = (await sql`
    SELECT id, full_name FROM users WHERE email = 'buyer@keyhold.in'
  `) as { id: string; full_name: string }[]

  // A vacant unit with no live listing — the state the "List it" button targets.
  const [unit] = (await sql`
    SELECT u.id, u.market_rent FROM units u
    WHERE u.org_id = ${org.id} AND u.status = 'vacant'
      AND NOT EXISTS (
        SELECT 1 FROM listings l WHERE l.unit_id = u.id AND l.status = 'published'
      )
    LIMIT 1
  `) as { id: string; market_rent: string }[]

  check('found a vacant, unlisted unit to test with', !!unit)
  if (!unit) process.exit(1)

  const listingId = randomUUID()
  const enquiryId = randomUUID()
  let leaseId = ''
  let tenantId = ''

  try {
    // --- bridge one: vacancy becomes a listing -----------------------------
    await sql`
      INSERT INTO listings (id, owner_user_id, org_id, unit_id, kind, title,
        description, price, deposit, address, locality, city, state, pincode,
        bedrooms, bathrooms, sqft, status, published_at, papers_verified)
      SELECT ${listingId}, ${owner.id}, ${org.id}, u.id, 'rent',
             'bridge test listing', 'created by scripts/bridge-check.ts',
             u.market_rent, u.market_rent * 10,
             p.address, p.locality, p.city, p.state, p.pincode,
             u.bedrooms, u.bathrooms, u.sqft, 'published', now(), true
      FROM units u JOIN properties p ON p.id = u.property_id
      WHERE u.id = ${unit.id}
    `
    const [pub] = (await sql`
      SELECT l.id, l.unit_id, l.org_id, l.status
      FROM listings l WHERE l.id = ${listingId}
    `) as { unit_id: string; org_id: string; status: string }[]

    check('listing is linked back to the unit', pub.unit_id === unit.id)
    check('listing carries the org', pub.org_id === org.id)
    check('listing is published', pub.status === 'published')

    const [publicVisible] = (await sql`
      SELECT count(*)::int AS n FROM listings
      WHERE id = ${listingId} AND status = 'published'
    `) as { n: number }[]
    check('vacancy is now publicly searchable', publicVisible.n === 1)

    // --- bridge two: enquiry becomes a lease --------------------------------
    await sql`
      INSERT INTO enquiries (id, listing_id, buyer_user_id, message)
      VALUES (${enquiryId}, ${listingId}, ${buyer.id}, 'bridge test enquiry')
    `

    const enquiry = await findConvertibleEnquiry(org.id, enquiryId)
    check('enquiry is convertible', !!enquiry && enquiry.unit_id === unit.id)
    if (!enquiry) throw new Error('no enquiry')

    const start = new Date().toISOString().slice(0, 10)
    ;({ leaseId, tenantId } = await executeConversion(org.id, enquiry, {
      start,
      months: 11,
      rentDueDay: 5,
    }))

    const [after] = (await sql`
      SELECT
        (SELECT status FROM units WHERE id = ${unit.id})::text AS unit_status,
        (SELECT status FROM listings WHERE id = ${listingId})::text AS listing_status,
        (SELECT status FROM enquiries WHERE id = ${enquiryId})::text AS enquiry_status,
        (SELECT count(*) FROM leases WHERE id = ${leaseId})::int AS leases,
        (SELECT count(*) FROM tenants WHERE id = ${tenantId})::int AS tenants,
        (SELECT count(*) FROM invoices WHERE lease_id = ${leaseId})::int AS invoices,
        (SELECT rent_amount FROM leases WHERE id = ${leaseId})::float8 AS rent,
        (SELECT user_id FROM tenants WHERE id = ${tenantId})::text AS tenant_user
    `) as Record<string, string | number>[]

    check('unit is now occupied', after.unit_status === 'occupied', String(after.unit_status))
    check('listing is closed', after.listing_status === 'closed', String(after.listing_status))
    check('enquiry is marked converted', after.enquiry_status === 'converted', String(after.enquiry_status))
    check('lease was created', after.leases === 1)
    check('tenant was created', after.tenants === 1)
    check('first invoice was raised', after.invoices === 1)
    check('rent matches the listed price', Number(after.rent) === Number(unit.market_rent))
    check('tenant is linked to the buyer login', after.tenant_user === buyer.id)

    // The buyer can now reach the portal, which is the whole point of linking.
    const [portal] = (await sql`
      SELECT count(*)::int AS n FROM tenants WHERE user_id = ${buyer.id}
    `) as { n: number }[]
    check('buyer now has a tenancy for the portal', portal.n >= 1)

    // Re-converting must not double-write.
    const again = await findConvertibleEnquiry(org.id, enquiryId)
    check('second conversion is refused', again?.enquiry_status === 'converted')
  } finally {
    // Roll back only what this script created, by id.
    //
    // This previously matched on `created_at > now() - interval '5 minutes'`,
    // which after a fresh seed matched every seeded tenant — and ON DELETE
    // CASCADE then took their leases and invoices too. Time windows are not
    // identity. Delete exactly the ids this run produced, nothing else.
    await sql`DELETE FROM invoices WHERE lease_id = ${leaseId}`
    await sql`DELETE FROM leases WHERE id = ${leaseId}`
    await sql`DELETE FROM tenants WHERE id = ${tenantId}`
    await sql`DELETE FROM enquiry_messages WHERE enquiry_id = ${enquiryId}`
    await sql`DELETE FROM enquiries WHERE id = ${enquiryId}`
    await sql`DELETE FROM listings WHERE id = ${listingId}`
    await sql`UPDATE units SET status = 'vacant' WHERE id = ${unit.id}`
    console.log('\n(test data rolled back)')
  }

  console.log(failed === 0 ? '\nall bridge checks passed' : `\n${failed} check(s) failed`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
