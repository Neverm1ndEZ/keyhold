import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySessionToken } from '@/lib/jwt'

/**
 * Next 16 renamed `middleware` to `proxy`.
 *
 * This only answers "is there a valid session?" and redirects to /login if not.
 * It is a convenience so signed-out users get a sign-in page instead of an
 * error — it is NOT the authorisation boundary. Which org's data you can see,
 * what your role permits and whether you are verified enough to act are all
 * decided in lib/auth.ts, at the point the data is actually touched.
 */

const PROTECTED = [
  '/dashboard',
  '/properties',
  '/tenants',
  '/leases',
  '/rent',
  '/maintenance',
  '/vendors',
  '/settings',
  '/portal',
  '/sell',
  '/me',
  '/onboarding',
]

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  const needsAuth = PROTECTED.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  )
  if (!needsAuth) return NextResponse.next()

  const token = request.cookies.get(SESSION_COOKIE)?.value
  const session = token ? await verifySessionToken(token) : null

  if (!session) {
    const url = new URL('/login', request.url)
    url.searchParams.set('next', pathname)
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
