import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import type { OrgRole, TrustLevel } from './types'

export const SESSION_COOKIE = 'keyhold_session'
const MAX_AGE_SECONDS = 60 * 60 * 12 // 12 hours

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
 * Verify a token. The algorithm is pinned so a token claiming `alg: none`
 * (or a swapped algorithm) is rejected rather than trusted.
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

export async function setSessionCookie(claims: SessionClaims): Promise<void> {
  const jar = await cookies()
  jar.set(SESSION_COOKIE, await signSession(claims), {
    httpOnly: true, // not readable from JS, so XSS cannot exfiltrate it
    sameSite: 'lax', // blocks cross-site POSTs while keeping normal navigation
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  })
}

export async function readSession(): Promise<SessionClaims | null> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  return token ? verifySessionToken(token) : null
}

export async function clearSession(): Promise<void> {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
}
