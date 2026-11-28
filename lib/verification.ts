import { createHmac, randomInt } from 'node:crypto'
import type { VerificationKind } from './types'

/* ------------------------------------------------------------------ Verhoeff
 * The checksum the UIDAI actually uses for Aadhaar. Catches every single-digit
 * error and every adjacent transposition, which is what makes it worth
 * implementing rather than faking: a mock that accepts 111111111111 teaches a
 * reviewer nothing, while one that rejects a typo behaves like the real thing
 * at the only layer we can honestly implement.
 */
// prettier-ignore
const D = [
  [0,1,2,3,4,5,6,7,8,9],
  [1,2,3,4,0,6,7,8,9,5],
  [2,3,4,0,1,7,8,9,5,6],
  [3,4,0,1,2,8,9,5,6,7],
  [4,0,1,2,3,9,5,6,7,8],
  [5,9,8,7,6,0,4,3,2,1],
  [6,5,9,8,7,1,0,4,3,2],
  [7,6,5,9,8,2,1,0,4,3],
  [8,7,6,5,9,3,2,1,0,4],
  [9,8,7,6,5,4,3,2,1,0],
]
// prettier-ignore
const P = [
  [0,1,2,3,4,5,6,7,8,9],
  [1,5,7,6,2,8,3,0,9,4],
  [5,8,0,3,7,9,6,1,4,2],
  [8,9,1,6,0,4,3,5,2,7],
  [9,4,5,3,1,2,6,8,7,0],
  [4,2,8,6,5,7,3,9,0,1],
  [2,7,9,3,8,0,6,4,1,5],
  [7,0,4,6,9,1,3,2,5,8],
]
const INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9]

/** True when `digits` (including its trailing check digit) is Verhoeff-valid. */
export function verhoeffValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false
  let c = 0
  const reversed = digits.split('').reverse()
  for (let i = 0; i < reversed.length; i++) {
    c = D[c][P[i % 8][Number(reversed[i])]]
  }
  return c === 0
}

/** The check digit that makes `payload` valid once appended. */
export function verhoeffChecksum(payload: string): number {
  let c = 0
  const reversed = payload.split('').reverse()
  for (let i = 0; i < reversed.length; i++) {
    c = D[c][P[(i + 1) % 8][Number(reversed[i])]]
  }
  return INV[c]
}

/* ---------------------------------------------------------------- validators */

export type ValidationResult = { ok: true } | { ok: false; reason: string }

export function validateAadhaar(raw: string): ValidationResult {
  const n = raw.replace(/[\s-]/g, '')
  if (!/^\d{12}$/.test(n)) return { ok: false, reason: 'Aadhaar must be 12 digits.' }
  if (/^[01]/.test(n)) return { ok: false, reason: 'Aadhaar cannot begin with 0 or 1.' }
  if (!verhoeffValid(n)) return { ok: false, reason: 'Checksum failed — check for a typo.' }
  return { ok: true }
}

// 4th character encodes the holder type; P is an individual.
const PAN_ENTITY = 'ABCFGHLJPTKE'

export function validatePan(raw: string): ValidationResult {
  const n = raw.toUpperCase().trim()
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(n)) {
    return { ok: false, reason: 'PAN must look like ABCDE1234F.' }
  }
  if (!PAN_ENTITY.includes(n[3])) {
    return { ok: false, reason: `"${n[3]}" is not a valid PAN holder type.` }
  }
  return { ok: true }
}

// Two-letter state, two-digit RTO, four-digit year, then seven digits.
export function validateDl(raw: string): ValidationResult {
  const n = raw.toUpperCase().replace(/[\s-]/g, '')
  if (!/^[A-Z]{2}\d{2}(19|20)\d{2}\d{7}$/.test(n)) {
    return { ok: false, reason: 'Licence must look like KA012020 0001234.' }
  }
  return { ok: true }
}

export function validateDocument(
  kind: VerificationKind,
  raw: string,
): ValidationResult {
  switch (kind) {
    case 'aadhaar':
      return validateAadhaar(raw)
    case 'pan':
      return validatePan(raw)
    case 'dl':
      return validateDl(raw)
    case 'property_papers':
      return /^[A-Z0-9/-]{6,}$/i.test(raw.trim())
        ? { ok: true }
        : { ok: false, reason: 'Enter the registration or khata number.' }
  }
}

/* -------------------------------------------------------- storage & masking */

export function normalise(kind: VerificationKind, raw: string): string {
  return kind === 'aadhaar' || kind === 'dl'
    ? raw.replace(/[\s-]/g, '').toUpperCase()
    : raw.trim().toUpperCase()
}

/**
 * Full document numbers are never persisted. We keep the last four characters
 * for display and an HMAC for duplicate detection; the rest is discarded before
 * the value reaches the database.
 */
export function hashNumber(normalised: string): string {
  const key = process.env.VERIFICATION_SECRET
  if (!key || key.length < 32) {
    throw new Error('VERIFICATION_SECRET must be set to at least 32 characters.')
  }
  return createHmac('sha256', key).update(normalised).digest('base64url')
}

export function lastFour(normalised: string): string {
  return normalised.slice(-4)
}

export function maskNumber(kind: VerificationKind, last4: string): string {
  if (kind === 'aadhaar') return `XXXX XXXX ${last4}`
  if (kind === 'pan') return `XXXXX${last4}`
  return `XXXX${last4}`
}

/* ------------------------------------------------------------ mock provider
 * The seam a real KYC client (Digilocker, Signzy) would slot into. Everything
 * above this line is genuine; everything below is simulated.
 */

export function generateOtp(): string {
  return String(randomInt(100000, 1000000))
}

export type ProviderDecision =
  | { status: 'verified' }
  | { status: 'rejected'; reason: string }

/**
 * Deterministic so the unhappy path can be demonstrated: an otherwise-valid
 * Aadhaar ending in 0 is always rejected. Without this there is no way to show
 * the rejected state without building an admin review queue.
 */
export function mockProviderDecision(
  kind: VerificationKind,
  normalised: string,
): ProviderDecision {
  if (kind === 'aadhaar' && normalised.endsWith('0')) {
    return {
      status: 'rejected',
      reason: 'UIDAI records do not match the name on this account.',
    }
  }
  if (kind === 'property_papers' && normalised.toUpperCase().startsWith('X')) {
    return { status: 'rejected', reason: 'No matching record at the sub-registrar office.' }
  }
  return { status: 'verified' }
}

/* ------------------------------------------------------------------- check */

/** Run with: npx tsx lib/verification.ts */
function selfCheck() {
  const assert = (cond: boolean, msg: string) => {
    if (!cond) throw new Error(`FAIL: ${msg}`)
  }

  // Round-trip: a generated check digit must validate.
  for (const payload of ['23456789012', '98765432101', '34567890123']) {
    const full = payload + verhoeffChecksum(payload)
    assert(verhoeffValid(full), `generated checksum should validate: ${full}`)

    // Single-digit error must be caught.
    const tampered =
      full.slice(0, 3) + ((Number(full[3]) + 1) % 10) + full.slice(4)
    assert(!verhoeffValid(tampered), `tampered digit should fail: ${tampered}`)

    // Adjacent transposition must be caught.
    if (full[5] !== full[6]) {
      const swapped = full.slice(0, 5) + full[6] + full[5] + full.slice(7)
      assert(!verhoeffValid(swapped), `transposition should fail: ${swapped}`)
    }
  }

  assert(!validateAadhaar('111111111111').ok, 'repunit must fail checksum')
  assert(!validateAadhaar('0234567890123').ok, 'leading zero must fail')
  assert(validatePan('ABCPE1234F').ok, 'valid PAN should pass')
  assert(!validatePan('ABCDE1234F').ok, 'D is not a valid holder type')
  assert(!validatePan('ABC1234F').ok, 'short PAN should fail')
  assert(validateDl('KA0120200001234').ok, 'valid DL should pass')
  assert(!validateDl('KA01190012345').ok, 'bad DL should fail')

  console.log('verification.ts: all checks passed')
}

if (process.argv[1]?.endsWith('verification.ts')) selfCheck()
