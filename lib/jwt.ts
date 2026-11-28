import { SignJWT, jwtVerify } from 'jose'
import type { OrgRole, TrustLevel } from './types'

/**
 * Token signing and verification only.
 *
 * Deliberately free of `next/headers` so `proxy.ts` can import it — proxy runs
 * before a request reaches a route and has no cookie store of its own.
 */

export const SESSION_COOKIE = 'keyhold_session'
export const MAX_AGE_SECONDS = 60 * 60 * 12 // 12 hours

export type SessionClaims = {
  sub: string
  email: string
  name: string
  trust: TrustLevel
  /** Active organisation, when the user is acting as a landlord. */
  orgId?: string
  role?: OrgRole
}

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET
  if (!value || value.length < 32) {
    throw new Error(
      'SESSION_SECRET must be set to at least 32 characters. ' +
        'Generate one with: openssl rand -base64 48',
    )
  }
  return new TextEncoder().encode(value)
}

export async function signSession(claims: SessionClaims): Promise<string> {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secret())
}

/**
 * The algorithm is pinned, so a token claiming `alg: none` — or swapping HS256
 * for something the verifier would accept with a different key — is rejected
 * rather than trusted.
 */
export async function verifySessionToken(
  token: string,
): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      algorithms: ['HS256'],
    })
    return payload as unknown as SessionClaims
  } catch {
    return null
  }
}
