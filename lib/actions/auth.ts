'use server'

import { randomUUID } from 'node:crypto'
import { redirect } from 'next/navigation'
import { sql } from '../db'
import { dummyHash, hashPassword, verifyPassword } from '../password'
import { createOrgSchema, loginSchema, signupSchema } from '../schemas/auth'
import {
  clearSession,
  readSession,
  setSessionCookie,
  type SessionClaims,
} from '../session'
import type { OrgRole, TrustLevel } from '../types'

export type ActionState = {
  error?: string
  fieldErrors?: Record<string, string[]>
} | null

const MAX_ATTEMPTS = 5
const LOCKOUT_MINUTES = 15

type UserRow = {
  id: string
  email: string
  full_name: string
  password_hash: string
  trust_level: TrustLevel
  failed_attempts: number
  locked_until: string | null
}

/** Where a user lands after signing in, based on what they actually are. */
async function landingFor(userId: string): Promise<string> {
  const [org] = (await sql`
    SELECT org_id, role FROM org_members WHERE user_id = ${userId} LIMIT 1
  `) as { org_id: string; role: OrgRole }[]
  if (org) return '/dashboard'

  const [tenant] = (await sql`
    SELECT id FROM tenants WHERE user_id = ${userId} LIMIT 1
  `) as { id: string }[]
  if (tenant) return '/portal'

  return '/listings'
}

async function claimsFor(user: {
  id: string
  email: string
  full_name: string
  trust_level: TrustLevel
}): Promise<SessionClaims> {
  const [org] = (await sql`
    SELECT org_id, role FROM org_members
    WHERE user_id = ${user.id}
    ORDER BY created_at
    LIMIT 1
  `) as { org_id: string; role: OrgRole }[]

  return {
    sub: user.id,
    email: user.email,
    name: user.full_name,
    trust: user.trust_level,
    orgId: org?.org_id,
    role: org?.role,
  }
}

/* -------------------------------------------------------------------- login */

export async function login(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors }
  }
  const { email, password } = parsed.data

  const [user] = (await sql`
    SELECT id, email, full_name, password_hash, trust_level,
           failed_attempts, locked_until
    FROM users WHERE email = ${email}
  `) as UserRow[]

  // No such user: still burn the same scrypt work, so response time does not
  // reveal whether the address is registered.
  if (!user) {
    await verifyPassword(password, await dummyHash())
    return { error: 'Invalid email or password.' }
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    const mins = Math.ceil(
      (new Date(user.locked_until).getTime() - Date.now()) / 60000,
    )
    // This does reveal the account exists. Accepted: telling someone their own
    // account is temporarily locked is worth more than the enumeration it leaks,
    // and the unknown-email path above is still constant-time.
    return { error: `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` }
  }

  if (!(await verifyPassword(password, user.password_hash))) {
    const attempts = user.failed_attempts + 1
    if (attempts >= MAX_ATTEMPTS) {
      await sql`
        UPDATE users
        SET failed_attempts = 0,
            locked_until = now() + (${LOCKOUT_MINUTES} || ' minutes')::interval
        WHERE id = ${user.id}
      `
      return { error: `Too many failed attempts. Try again in ${LOCKOUT_MINUTES} minutes.` }
    }
    await sql`UPDATE users SET failed_attempts = ${attempts} WHERE id = ${user.id}`
    return { error: 'Invalid email or password.' }
  }

  await sql`
    UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ${user.id}
  `
  await setSessionCookie(await claimsFor(user))
  redirect(await landingFor(user.id))
}

/* ------------------------------------------------------------------- signup */

export async function signup(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = signupSchema.safeParse({
    fullName: formData.get('fullName'),
    email: formData.get('email'),
    phone: formData.get('phone'),
    password: formData.get('password'),
  })
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors }
  }
  const { fullName, email, phone, password } = parsed.data

  const id = randomUUID()
  const hash = await hashPassword(password)

  // ON CONFLICT rather than a SELECT-then-INSERT: two simultaneous signups with
  // the same address would both pass the check and one would hit the unique
  // constraint as a 500.
  const inserted = (await sql`
    INSERT INTO users (id, email, password_hash, full_name, phone)
    VALUES (${id}, ${email}, ${hash}, ${fullName}, ${phone || null})
    ON CONFLICT (email) DO NOTHING
    RETURNING id, email, full_name, trust_level
  `) as { id: string; email: string; full_name: string; trust_level: TrustLevel }[]

  if (inserted.length === 0) {
    return { fieldErrors: { email: ['An account with that email already exists.'] } }
  }

  await setSessionCookie(await claimsFor(inserted[0]))
  redirect('/listings')
}

/* ------------------------------------------------------------------- logout */

export async function logout(): Promise<void> {
  await clearSession()
  redirect('/login')
}

/* --------------------------------------------------------------------- orgs */

export async function createOrg(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await readSession()
  if (!session) redirect('/login')

  const parsed = createOrgSchema.safeParse({
    name: formData.get('name'),
    city: formData.get('city'),
  })
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const base = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  const slug = `${base || 'org'}-${randomUUID().slice(0, 6)}`
  const orgId = randomUUID()

  // One statement, so a failure cannot leave an org with no owner.
  await sql`
    WITH new_org AS (
      INSERT INTO orgs (id, name, slug, city)
      VALUES (${orgId}, ${parsed.data.name}, ${slug}, ${parsed.data.city || null})
      RETURNING id
    )
    INSERT INTO org_members (org_id, user_id, role)
    SELECT id, ${session.sub}, 'owner' FROM new_org
  `

  await setSessionCookie({ ...session, orgId, role: 'owner' })
  redirect('/dashboard')
}

export async function switchOrg(orgId: string): Promise<void> {
  const session = await readSession()
  if (!session) redirect('/login')

  const [member] = (await sql`
    SELECT role FROM org_members
    WHERE org_id = ${orgId} AND user_id = ${session.sub}
  `) as { role: OrgRole }[]

  // Never trust the submitted id — switching is an authorisation decision.
  if (!member) redirect('/dashboard')

  await setSessionCookie({ ...session, orgId, role: member.role })
  redirect('/dashboard')
}
