import { sql } from './db'
import { readSession } from './session'
import { meetsTrust, type OrgRole, type TrustLevel } from './types'

/**
 * Tenant isolation, enforced by the compiler.
 *
 * `OrgCtx` carries a branded property that cannot be produced outside this
 * module — there is no way to write an object literal that satisfies it. Every
 * repository function takes a context as its first argument, so it is *not
 * possible to call a data function without having first proven membership*.
 * Forgetting the check is a build error, not a query that quietly returns
 * another landlord's rows.
 *
 * The three contexts are mutually incompatible on purpose: a `TenantCtx` will
 * not satisfy a parameter typed `OrgCtx`, so a portal handler cannot reach a
 * management repository even by accident.
 */
declare const brand: unique symbol

export type UserCtx = {
  userId: string
  email: string
  name: string
  trust: TrustLevel
  readonly [brand]: 'user'
}

export type OrgCtx = {
  userId: string
  orgId: string
  role: OrgRole
  trust: TrustLevel
  readonly [brand]: 'org'
}

export type TenantCtx = {
  userId: string
  tenantId: string
  orgId: string
  readonly [brand]: 'tenant'
}

export type AuthErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'needs_verification'
  | 'no_org'
  | 'no_tenancy'

export class AuthError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    message: string,
    readonly required?: TrustLevel,
  ) {
    super(message)
    this.name = 'AuthError'
  }
}

export async function requireUser(): Promise<UserCtx> {
  const session = await readSession()
  if (!session) {
    throw new AuthError('unauthenticated', 'Sign in to continue.')
  }
  return {
    userId: session.sub,
    email: session.email,
    name: session.name,
    trust: session.trust,
  } as UserCtx
}

/** Returns null instead of throwing — for pages that render differently when signed in. */
export async function optionalUser(): Promise<UserCtx | null> {
  try {
    return await requireUser()
  } catch {
    return null
  }
}

/**
 * Gate on verification level.
 *
 * Trust is re-read from the database rather than taken from the session claim:
 * a token issued before the user verified would otherwise under-report, and one
 * issued before a revocation would over-report. This gates publishing and
 * enquiring — both mutations — so the extra query is not on a hot path.
 */
export async function requireTrust(required: TrustLevel): Promise<UserCtx> {
  const user = await requireUser()
  const rows = (await sql`
    SELECT trust_level FROM users WHERE id = ${user.userId}
  `) as { trust_level: TrustLevel }[]

  const actual = rows[0]?.trust_level ?? 'unverified'
  if (!meetsTrust(actual, required)) {
    throw new AuthError(
      'needs_verification',
      required === 'seller_verified'
        ? 'Verify your identity and property papers before publishing a listing.'
        : 'Verify your identity before contacting owners.',
      required,
    )
  }
  return { ...user, trust: actual } as UserCtx
}

/**
 * Prove membership of the active organisation.
 *
 * Membership is checked against the database on every call. The signed claim
 * proves who the user *was* when the token was issued, not that they still
 * belong to the org — a removed colleague would otherwise keep access until
 * their token expired.
 */
export async function requireOrg(role?: OrgRole): Promise<OrgCtx> {
  const session = await readSession()
  if (!session) {
    throw new AuthError('unauthenticated', 'Sign in to continue.')
  }
  if (!session.orgId) {
    throw new AuthError('no_org', 'Create or select an organisation first.')
  }

  const rows = (await sql`
    SELECT role FROM org_members
    WHERE org_id = ${session.orgId} AND user_id = ${session.sub}
  `) as { role: OrgRole }[]

  if (rows.length === 0) {
    throw new AuthError('forbidden', 'You do not have access to this organisation.')
  }

  const actual = rows[0].role
  if (role === 'owner' && actual !== 'owner') {
    throw new AuthError('forbidden', 'Only the organisation owner can do that.')
  }

  return {
    userId: session.sub,
    orgId: session.orgId,
    role: actual,
    trust: session.trust,
  } as OrgCtx
}

export async function optionalOrg(): Promise<OrgCtx | null> {
  try {
    return await requireOrg()
  } catch {
    return null
  }
}

/** Portal access: the caller must be linked to a tenant record. */
export async function requireTenant(): Promise<TenantCtx> {
  const session = await readSession()
  if (!session) {
    throw new AuthError('unauthenticated', 'Sign in to continue.')
  }

  const rows = (await sql`
    SELECT id, org_id FROM tenants
    WHERE user_id = ${session.sub}
    ORDER BY created_at DESC
    LIMIT 1
  `) as { id: string; org_id: string }[]

  if (rows.length === 0) {
    throw new AuthError('no_tenancy', 'This account is not linked to a tenancy.')
  }

  return {
    userId: session.sub,
    tenantId: rows[0].id,
    orgId: rows[0].org_id,
  } as TenantCtx
}

/** Every org the user belongs to — for the org switcher. */
export async function userOrgs(userId: string) {
  return (await sql`
    SELECT o.id, o.name, o.slug, m.role
    FROM org_members m
    JOIN orgs o ON o.id = m.org_id
    WHERE m.user_id = ${userId}
    ORDER BY o.name
  `) as { id: string; name: string; slug: string; role: OrgRole }[]
}

/**
 * Tenant context, or null when the signed-in user has no tenancy.
 *
 * Portal pages use this rather than requireTenant() so a landlord or buyer who
 * lands on /portal gets an explanation instead of a 500. The isolation
 * guarantee is unchanged — a TenantCtx is still only ever built from a real
 * tenant record belonging to the caller.
 */
export async function optionalTenant(): Promise<TenantCtx | null> {
  try {
    return await requireTenant()
  } catch {
    return null
  }
}
