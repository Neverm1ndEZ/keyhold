import { cookies } from 'next/headers'
import {
  MAX_AGE_SECONDS,
  SESSION_COOKIE,
  signSession,
  verifySessionToken,
  type SessionClaims,
} from './jwt'

export { SESSION_COOKIE, type SessionClaims }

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
