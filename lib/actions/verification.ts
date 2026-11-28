'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireUser } from '../auth'
import { sql } from '../db'
import { readSession, setSessionCookie } from '../session'
import type { TrustLevel, VerificationKind } from '../types'
import {
  generateOtp,
  hashNumber,
  lastFour,
  mockProviderDecision,
  normalise,
  validateDocument,
} from '../verification'

export type VerifyState = {
  error?: string
  /** Set when an Aadhaar submission is awaiting its OTP. */
  pending?: { id: string; otp: string; last4: string }
  verified?: boolean
  rejected?: string
} | null

const submitSchema = z.object({
  kind: z.enum(['aadhaar', 'pan', 'dl', 'property_papers']),
  number: z.string().trim().min(4, 'Enter the document number.').max(40),
  propertyRef: z.string().trim().max(120).optional(),
})

/**
 * Recompute trust from the verification records.
 *
 * Derived rather than stored independently, so the two can never disagree.
 * seller_verified requires an identity document *and* property papers — you
 * cannot publish a listing by proving only who you are.
 */
async function recomputeTrust(userId: string): Promise<TrustLevel> {
  const [row] = (await sql`
    UPDATE users SET trust_level = CASE
      WHEN EXISTS (
        SELECT 1 FROM verifications
        WHERE user_id = ${userId} AND status = 'verified'
          AND kind IN ('aadhaar','pan','dl')
      ) AND EXISTS (
        SELECT 1 FROM verifications
        WHERE user_id = ${userId} AND status = 'verified'
          AND kind = 'property_papers'
      ) THEN 'seller_verified'::trust_level
      WHEN EXISTS (
        SELECT 1 FROM verifications
        WHERE user_id = ${userId} AND status = 'verified'
          AND kind IN ('aadhaar','pan','dl')
      ) THEN 'id_verified'::trust_level
      ELSE 'unverified'::trust_level
    END
    WHERE id = ${userId}
    RETURNING trust_level
  `) as { trust_level: TrustLevel }[]

  // Re-issue the cookie so the header and nav reflect the new level without a
  // sign-out. Authorisation itself always re-reads from the database, so this
  // is a display concern, not a security one.
  const session = await readSession()
  if (session) await setSessionCookie({ ...session, trust: row.trust_level })

  return row.trust_level
}

export async function submitVerification(
  _prev: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const user = await requireUser()

  const parsed = submitSchema.safeParse({
    kind: formData.get('kind'),
    number: formData.get('number'),
    propertyRef: formData.get('propertyRef') ?? undefined,
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  }
  const kind = parsed.data.kind as VerificationKind

  // Real format and checksum validation happens before anything is stored.
  const valid = validateDocument(kind, parsed.data.number)
  if (!valid.ok) return { error: valid.reason }

  const normalised = normalise(kind, parsed.data.number)
  const hash = hashNumber(normalised)
  const last4 = lastFour(normalised)

  // The same document must not verify two different accounts.
  const [clash] = (await sql`
    SELECT 1 AS hit FROM verifications
    WHERE kind = ${kind} AND number_hash = ${hash}
      AND user_id <> ${user.userId} AND status = 'verified'
  `) as { hit: number }[]
  if (clash) {
    return { error: 'That document is already linked to another account.' }
  }

  const id = randomUUID()

  if (kind === 'aadhaar') {
    const otp = generateOtp()
    await sql`
      INSERT INTO verifications (id, user_id, kind, last4, number_hash, status, otp_code)
      VALUES (${id}, ${user.userId}, ${kind}, ${last4}, ${hash}, 'pending', ${otp})
    `
    revalidatePath('/me/verification')
    return { pending: { id, otp, last4 } }
  }

  const decision = mockProviderDecision(kind, normalised)
  await sql`
    INSERT INTO verifications
      (id, user_id, kind, last4, number_hash, status, reject_reason, property_ref, reviewed_at)
    VALUES (
      ${id}, ${user.userId}, ${kind}, ${last4}, ${hash},
      ${decision.status}::verification_status,
      ${decision.status === 'rejected' ? decision.reason : null},
      ${parsed.data.propertyRef || null},
      now()
    )
  `
  await recomputeTrust(user.userId)
  revalidatePath('/me/verification')
  revalidatePath('/sell')

  return decision.status === 'verified'
    ? { verified: true }
    : { rejected: decision.reason }
}

const otpSchema = z.object({
  id: z.string().uuid(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
})

export async function confirmOtp(
  _prev: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const user = await requireUser()

  const parsed = otpSchema.safeParse({
    id: formData.get('id'),
    code: formData.get('code'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Check the code.' }
  }

  const [record] = (await sql`
    SELECT id, kind, last4, otp_code, status
    FROM verifications
    WHERE id = ${parsed.data.id} AND user_id = ${user.userId}
  `) as {
    id: string
    kind: VerificationKind
    last4: string
    otp_code: string | null
    status: string
  }[]

  if (!record || record.status !== 'pending') {
    return { error: 'That verification is no longer awaiting a code.' }
  }
  if (record.otp_code !== parsed.data.code) {
    return { error: 'That code is not right. Check and try again.' }
  }

  // The provider's verdict is applied only after the OTP checks out. Aadhaar
  // numbers ending in 0 are deterministically rejected so the unhappy path is
  // demonstrable without an admin review queue.
  const decision = mockProviderDecision(record.kind, record.last4)
  await sql`
    UPDATE verifications
    SET status = ${decision.status}::verification_status,
        reject_reason = ${decision.status === 'rejected' ? decision.reason : null},
        otp_code = NULL,
        reviewed_at = now()
    WHERE id = ${record.id}
  `

  await recomputeTrust(user.userId)
  revalidatePath('/me/verification')
  revalidatePath('/sell')

  return decision.status === 'verified'
    ? { verified: true }
    : { rejected: decision.reason }
}

export async function removeVerification(id: string): Promise<void> {
  const user = await requireUser()
  await sql`
    DELETE FROM verifications WHERE id = ${id} AND user_id = ${user.userId}
  `
  await recomputeTrust(user.userId)
  revalidatePath('/me/verification')
}
