'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { AuthError, requireOrg, requireTrust } from '../auth'
import { sql } from '../db'
import { executeConversion, findConvertibleEnquiry } from '../repos/bridges'

export type BridgeState = {
  error?: string
  needsVerification?: boolean
  listingId?: string
  leaseId?: string
} | null

/**
 * Bridge one: a vacant unit becomes a public listing.
 *
 * The listing keeps `unit_id` and `org_id`, so the vacancy and the listing are
 * the same object rather than two records that drift apart. Letting the unit
 * closes the listing automatically (see convertEnquiryToLease), so nobody
 * enquires about a flat that is already gone.
 */
export async function publishVacancy(
  _prev: BridgeState,
  formData: FormData,
): Promise<BridgeState> {
  const ctx = await requireOrg()
  const unitId = String(formData.get('unitId') ?? '')
  if (!unitId) return { error: 'Missing unit.' }

  try {
    await requireTrust('seller_verified')
  } catch (err) {
    if (err instanceof AuthError) {
      return { error: err.message, needsVerification: true }
    }
    throw err
  }

  const [unit] = (await sql`
    SELECT u.id, u.unit_number, u.bedrooms, u.bathrooms, u.sqft,
           u.market_rent, u.status,
           p.name AS property_name, p.address, p.locality, p.city,
           p.state, p.pincode, p.image_urls
    FROM units u
    JOIN properties p ON p.id = u.property_id
    WHERE u.id = ${unitId} AND u.org_id = ${ctx.orgId}
  `) as Record<string, string | number | string[]>[]

  if (!unit) return { error: 'That unit is not in this portfolio.' }
  if (unit.status !== 'vacant') {
    return { error: 'Only vacant units can be listed.' }
  }

  const [existing] = (await sql`
    SELECT id FROM listings
    WHERE unit_id = ${unitId} AND status IN ('published', 'under_offer')
  `) as { id: string }[]
  if (existing) return { listingId: existing.id }

  // Deposit convention varies sharply by city: ten months is normal in
  // Bengaluru and would be unthinkable in Delhi NCR.
  const depositMonths =
    unit.city === 'Bengaluru' ? 10 : unit.city === 'Mumbai' ? 3 : unit.city === 'Pune' ? 4 : 2

  const id = randomUUID()
  await sql`
    INSERT INTO listings (
      id, owner_user_id, org_id, unit_id, kind, title, description,
      price, deposit, address, locality, city, state, pincode,
      bedrooms, bathrooms, sqft, furnishing, available_from,
      amenities, image_urls, papers_verified, status, published_at
    ) VALUES (
      ${id}, ${ctx.userId}, ${ctx.orgId}, ${unitId}, 'rent',
      ${`${unit.bedrooms} BHK in ${unit.locality}`},
      ${`Well-maintained ${unit.bedrooms} BHK at ${unit.property_name}, ${unit.locality}, ${unit.city}. Professionally managed — rent, receipts and maintenance requests are all handled through Keyhold.`},
      ${unit.market_rent}, ${Number(unit.market_rent) * depositMonths},
      ${unit.address}, ${unit.locality}, ${unit.city}, ${unit.state}, ${unit.pincode},
      ${unit.bedrooms}, ${unit.bathrooms}, ${unit.sqft},
      'semi_furnished', current_date,
      ARRAY['Lift','Power backup','Covered parking','24x7 security']::text[],
      ${unit.image_urls as string[]},
      true, 'published', now()
    )
  `

  revalidatePath('/properties')
  revalidatePath('/dashboard')
  revalidatePath('/listings')
  return { listingId: id }
}

export async function unpublishVacancy(listingId: string): Promise<void> {
  const ctx = await requireOrg()
  await sql`
    UPDATE listings SET status = 'closed'
    WHERE id = ${listingId} AND org_id = ${ctx.orgId}
  `
  revalidatePath('/properties')
  revalidatePath('/listings')
}

const convertSchema = z.object({
  enquiryId: z.string().uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  months: z.coerce.number().int().min(1).max(60).default(11),
  rentDueDay: z.coerce.number().int().min(1).max(28).default(5),
})

/**
 * Bridge two: a verified enquiry becomes a tenancy.
 *
 * Creates the tenant, the lease and the first invoice, flips the unit to
 * occupied, closes the listing and marks the enquiry converted — all in one
 * statement, so there is no window where a lease exists against a unit still
 * advertised as available.
 *
 * Only works on a listing that came from the portfolio (unit_id is set). An
 * individual seller's flat has no unit to lease.
 */
export async function convertEnquiryToLease(
  _prev: BridgeState,
  formData: FormData,
): Promise<BridgeState> {
  const ctx = await requireOrg()

  const parsed = convertSchema.safeParse({
    enquiryId: formData.get('enquiryId'),
    startDate: formData.get('startDate') || undefined,
    months: formData.get('months') || undefined,
    rentDueDay: formData.get('rentDueDay') || undefined,
  })
  if (!parsed.success) return { error: 'Check the lease details.' }

  const enquiry = await findConvertibleEnquiry(ctx.orgId, parsed.data.enquiryId)

  if (!enquiry) return { error: 'That enquiry is not on one of your listings.' }
  if (!enquiry.unit_id) {
    return { error: 'This listing is not linked to a unit in your portfolio.' }
  }
  if (enquiry.enquiry_status === 'converted') {
    return { error: 'That enquiry has already been converted.' }
  }
  if (enquiry.unit_status !== 'vacant') {
    return { error: 'That unit is no longer vacant.' }
  }

  const { leaseId } = await executeConversion(ctx.orgId, enquiry, {
    start: parsed.data.startDate ?? new Date().toISOString().slice(0, 10),
    months: parsed.data.months,
    rentDueDay: parsed.data.rentDueDay,
  })

  revalidatePath('/leases')
  revalidatePath('/properties')
  revalidatePath('/dashboard')
  revalidatePath('/sell/enquiries')
  revalidatePath('/listings')

  return { leaseId }
}
