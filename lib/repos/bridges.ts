import { randomUUID } from 'node:crypto'
import { sql } from '../db'

export type ConvertibleEnquiry = {
  enquiry_id: string
  enquiry_status: string
  listing_id: string
  unit_id: string | null
  price: string
  deposit: string | null
  buyer_id: string
  full_name: string
  email: string
  phone: string | null
  unit_status: string | null
}

export async function findConvertibleEnquiry(
  orgId: string,
  enquiryId: string,
): Promise<ConvertibleEnquiry | null> {
  const rows = (await sql`
    SELECT e.id AS enquiry_id, e.status AS enquiry_status,
           l.id AS listing_id, l.unit_id, l.price, l.deposit,
           u.id AS buyer_id, u.full_name, u.email, u.phone,
           un.status AS unit_status
    FROM enquiries e
    JOIN listings l ON l.id = e.listing_id
    JOIN users u    ON u.id = e.buyer_user_id
    LEFT JOIN units un ON un.id = l.unit_id
    WHERE e.id = ${enquiryId} AND l.org_id = ${orgId}
  `) as ConvertibleEnquiry[]
  return rows[0] ?? null
}

/**
 * The enquiry → lease write, as one statement.
 *
 * Creating the tenant, the lease and the first invoice, occupying the unit,
 * closing the listing and settling every enquiry on it all happen together.
 * Split across statements there would be a window in which a lease exists
 * against a unit still advertised as available — which is exactly the state
 * that produces a viewing for a flat that is already gone.
 *
 * Data-modifying CTEs in Postgres each execute exactly once and see the same
 * snapshot, so the ordering here is declarative rather than sequential.
 *
 * Lives in the repo layer rather than the action so it can be exercised
 * directly by scripts/bridge-check.ts without a request context.
 */
export async function executeConversion(
  orgId: string,
  enquiry: ConvertibleEnquiry,
  opts: { start: string; months: number; rentDueDay: number },
): Promise<{ leaseId: string; tenantId: string }> {
  const parts = enquiry.full_name.trim().split(/\s+/)
  const firstName = parts[0]
  const lastName = parts.slice(1).join(' ') || '—'

  const tenantId = randomUUID()
  const leaseId = randomUUID()

  await sql`
    WITH new_tenant AS (
      INSERT INTO tenants (id, org_id, user_id, first_name, last_name, email, phone)
      VALUES (${tenantId}, ${orgId}, ${enquiry.buyer_id},
              ${firstName}, ${lastName}, ${enquiry.email}, ${enquiry.phone})
      RETURNING id
    ),
    new_lease AS (
      INSERT INTO leases (id, org_id, unit_id, tenant_id, start_date, end_date,
                          rent_amount, deposit_amount, rent_due_day, status)
      SELECT ${leaseId}, ${orgId}, ${enquiry.unit_id}, nt.id,
             ${opts.start}::date,
             (${opts.start}::date + (${opts.months} || ' months')::interval
               - interval '1 day')::date,
             ${enquiry.price}::numeric,
             ${enquiry.deposit ?? enquiry.price}::numeric,
             ${opts.rentDueDay}, 'active'
      FROM new_tenant nt
      RETURNING id
    ),
    first_invoice AS (
      INSERT INTO invoices (id, org_id, lease_id, period_month, due_date,
                            amount_due, status)
      SELECT gen_random_uuid(), ${orgId}, nl.id,
             date_trunc('month', ${opts.start}::date)::date,
             (date_trunc('month', ${opts.start}::date)
               + (${opts.rentDueDay} - 1) * interval '1 day')::date,
             ${enquiry.price}::numeric, 'open'
      FROM new_lease nl
      ON CONFLICT (lease_id, period_month) DO NOTHING
      RETURNING id
    ),
    occupy AS (
      UPDATE units SET status = 'occupied'
      WHERE id = ${enquiry.unit_id} AND org_id = ${orgId}
      RETURNING id
    ),
    close_listing AS (
      UPDATE listings SET status = 'closed'
      WHERE id = ${enquiry.listing_id}
      RETURNING id
    ),
    close_others AS (
      UPDATE enquiries SET status = 'closed'
      WHERE listing_id = ${enquiry.listing_id} AND id <> ${enquiry.enquiry_id}
      RETURNING id
    )
    UPDATE enquiries SET status = 'converted'
    WHERE id = ${enquiry.enquiry_id}
    RETURNING id
  `

  return { leaseId, tenantId }
}
