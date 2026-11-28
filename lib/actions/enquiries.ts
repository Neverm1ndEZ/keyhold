'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { AuthError, requireTrust, requireUser } from '../auth'
import { sql } from '../db'

export type EnquiryState = {
  error?: string
  needsVerification?: boolean
  ok?: boolean
} | null

const enquirySchema = z.object({
  listingId: z.string().uuid(),
  message: z
    .string()
    .trim()
    .min(10, 'Add a line or two so the owner knows what you need.')
    .max(1000),
})

/**
 * Create an enquiry.
 *
 * Gated on `id_verified`. This is the point of the whole verification feature —
 * owners only hear from people who have proven who they are — so the check runs
 * server-side here, not by hiding the form.
 */
export async function createEnquiry(
  _prev: EnquiryState,
  formData: FormData,
): Promise<EnquiryState> {
  const parsed = enquirySchema.safeParse({
    listingId: formData.get('listingId'),
    message: formData.get('message'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Check your message.' }
  }

  let user
  try {
    user = await requireTrust('id_verified')
  } catch (err) {
    if (err instanceof AuthError) {
      return {
        error: err.message,
        needsVerification: err.code === 'needs_verification',
      }
    }
    throw err
  }

  const [listing] = (await sql`
    SELECT owner_user_id, status FROM listings WHERE id = ${parsed.data.listingId}
  `) as { owner_user_id: string; status: string }[]

  if (!listing || listing.status !== 'published') {
    return { error: 'That listing is no longer available.' }
  }
  if (listing.owner_user_id === user.userId) {
    return { error: 'This is your own listing.' }
  }

  // One enquiry per buyer per listing; a repeat send adds to the thread instead
  // of creating a duplicate the owner has to reconcile.
  const id = randomUUID()
  const [row] = (await sql`
    WITH upsert AS (
      INSERT INTO enquiries (id, listing_id, buyer_user_id, message)
      VALUES (${id}, ${parsed.data.listingId}, ${user.userId}, ${parsed.data.message})
      ON CONFLICT (listing_id, buyer_user_id) DO UPDATE SET status = 'new'
      RETURNING id
    )
    INSERT INTO enquiry_messages (id, enquiry_id, user_id, body)
    SELECT ${randomUUID()}, id, ${user.userId}, ${parsed.data.message} FROM upsert
    RETURNING enquiry_id
  `) as { enquiry_id: string }[]

  revalidatePath(`/listings/${parsed.data.listingId}`)
  revalidatePath('/me/enquiries')
  return { ok: true, error: undefined }
}

export async function toggleSaved(listingId: string): Promise<void> {
  const user = await requireUser()
  const [existing] = (await sql`
    SELECT 1 AS hit FROM saved_listings
    WHERE user_id = ${user.userId} AND listing_id = ${listingId}
  `) as { hit: number }[]

  if (existing) {
    await sql`
      DELETE FROM saved_listings
      WHERE user_id = ${user.userId} AND listing_id = ${listingId}
    `
  } else {
    await sql`
      INSERT INTO saved_listings (user_id, listing_id)
      VALUES (${user.userId}, ${listingId})
      ON CONFLICT DO NOTHING
    `
  }
  revalidatePath(`/listings/${listingId}`)
  revalidatePath('/me/saved')
}

const replySchema = z.object({
  enquiryId: z.string().uuid(),
  body: z.string().trim().min(1, 'Write something first.').max(2000),
})

/**
 * Reply in an enquiry thread.
 *
 * Either side may post, but only on a thread they are actually part of — the
 * buyer who raised it or the owner of the listing. Checked in one query rather
 * than trusting a flag from the form.
 */
export async function replyToEnquiry(
  _prev: EnquiryState,
  formData: FormData,
): Promise<EnquiryState> {
  const user = await requireUser()

  const parsed = replySchema.safeParse({
    enquiryId: formData.get('enquiryId'),
    body: formData.get('body'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Write something first.' }
  }

  const [party] = (await sql`
    SELECT (e.buyer_user_id = ${user.userId})  AS is_buyer,
           (l.owner_user_id = ${user.userId})  AS is_owner,
           e.listing_id
    FROM enquiries e
    JOIN listings l ON l.id = e.listing_id
    WHERE e.id = ${parsed.data.enquiryId}
  `) as { is_buyer: boolean; is_owner: boolean; listing_id: string }[]

  if (!party || (!party.is_buyer && !party.is_owner)) {
    return { error: 'You are not part of that conversation.' }
  }

  await sql`
    WITH msg AS (
      INSERT INTO enquiry_messages (id, enquiry_id, user_id, body)
      VALUES (${randomUUID()}, ${parsed.data.enquiryId}, ${user.userId}, ${parsed.data.body})
      RETURNING enquiry_id
    )
    UPDATE enquiries e
    SET status = CASE
      WHEN e.status = 'new' AND ${party.is_owner} THEN 'responded'::enquiry_status
      ELSE e.status
    END
    FROM msg WHERE e.id = msg.enquiry_id
  `

  revalidatePath('/sell/enquiries')
  revalidatePath('/me/enquiries')
  return { ok: true }
}

const viewingSchema = z.object({
  enquiryId: z.string().uuid(),
  scheduledAt: z.string().min(1, 'Pick a date and time.'),
})

/** Request or confirm a viewing. */
export async function scheduleViewing(
  _prev: EnquiryState,
  formData: FormData,
): Promise<EnquiryState> {
  const user = await requireUser()

  const parsed = viewingSchema.safeParse({
    enquiryId: formData.get('enquiryId'),
    scheduledAt: formData.get('scheduledAt'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Pick a date and time.' }
  }

  const [party] = (await sql`
    SELECT (e.buyer_user_id = ${user.userId}) AS is_buyer,
           (l.owner_user_id = ${user.userId}) AS is_owner
    FROM enquiries e
    JOIN listings l ON l.id = e.listing_id
    WHERE e.id = ${parsed.data.enquiryId}
  `) as { is_buyer: boolean; is_owner: boolean }[]

  if (!party || (!party.is_buyer && !party.is_owner)) {
    return { error: 'You are not part of that conversation.' }
  }

  await sql`
    WITH v AS (
      INSERT INTO viewings (id, enquiry_id, scheduled_at, status)
      VALUES (${randomUUID()}, ${parsed.data.enquiryId},
              ${parsed.data.scheduledAt}::timestamptz,
              ${party.is_owner ? 'confirmed' : 'requested'}::viewing_status)
      RETURNING enquiry_id
    )
    UPDATE enquiries e SET status = 'viewing_scheduled'
    FROM v WHERE e.id = v.enquiry_id
  `

  revalidatePath('/sell/enquiries')
  revalidatePath('/me/enquiries')
  return { ok: true }
}
