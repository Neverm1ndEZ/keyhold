import { sql } from '../db'
import type { TrustLevel, VerificationKind, VerificationStatus } from '../types'

export type VerificationRecord = {
  id: string
  kind: VerificationKind
  last4: string
  status: VerificationStatus
  reject_reason: string | null
  property_ref: string | null
  submitted_at: string
  reviewed_at: string | null
}

/**
 * The latest attempt per document type.
 *
 * Retries insert a new row rather than overwriting, so the history survives —
 * but the UI only ever cares about where each document currently stands.
 */
export async function myVerifications(
  userId: string,
): Promise<VerificationRecord[]> {
  return (await sql`
    SELECT DISTINCT ON (kind)
      id, kind, last4, status, reject_reason, property_ref,
      submitted_at, reviewed_at
    FROM verifications
    WHERE user_id = ${userId}
    ORDER BY kind, submitted_at DESC
  `) as VerificationRecord[]
}

export async function myTrust(userId: string): Promise<TrustLevel> {
  const [row] = (await sql`
    SELECT trust_level FROM users WHERE id = ${userId}
  `) as { trust_level: TrustLevel }[]
  return row?.trust_level ?? 'unverified'
}
