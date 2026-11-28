'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireOrg, requireTenant } from '../auth'
import { sql } from '../db'

export type MaintState = { error?: string; ok?: string } | null

/** Assign a vendor. Moves an open request to `assigned` in the same statement. */
export async function assignVendor(
  _prev: MaintState,
  formData: FormData,
): Promise<MaintState> {
  const ctx = await requireOrg()
  const parsed = z
    .object({ id: z.string().uuid(), vendorId: z.string().uuid() })
    .safeParse({ id: formData.get('id'), vendorId: formData.get('vendorId') })
  if (!parsed.success) return { error: 'Pick a vendor.' }

  const rows = (await sql`
    UPDATE maintenance_requests m
    SET vendor_id = ${parsed.data.vendorId},
        status = CASE WHEN m.status = 'open' THEN 'assigned'::maint_status
                      ELSE m.status END
    FROM vendors v
    WHERE m.id = ${parsed.data.id}
      AND m.org_id = ${ctx.orgId}
      AND v.id = ${parsed.data.vendorId}
      AND v.org_id = ${ctx.orgId}
    RETURNING m.id
  `) as { id: string }[]

  if (rows.length === 0) return { error: 'Could not assign that vendor.' }

  revalidatePath(`/maintenance/${parsed.data.id}`)
  revalidatePath('/maintenance')
  return { ok: 'Vendor assigned.' }
}

export async function setStatus(
  _prev: MaintState,
  formData: FormData,
): Promise<MaintState> {
  const ctx = await requireOrg()
  const parsed = z
    .object({
      id: z.string().uuid(),
      status: z.enum(['open', 'assigned', 'in_progress', 'resolved']),
      cost: z.coerce.number().min(0).optional(),
    })
    .safeParse({
      id: formData.get('id'),
      status: formData.get('status'),
      cost: formData.get('cost') || undefined,
    })
  if (!parsed.success) return { error: 'Could not update that request.' }

  const resolved = parsed.data.status === 'resolved'
  await sql`
    UPDATE maintenance_requests
    SET status = ${parsed.data.status}::maint_status,
        closed_at = ${resolved ? 'now()' : null}::timestamptz,
        cost = COALESCE(${parsed.data.cost ?? null}::numeric, cost)
    WHERE id = ${parsed.data.id} AND org_id = ${ctx.orgId}
  `

  revalidatePath(`/maintenance/${parsed.data.id}`)
  revalidatePath('/maintenance')
  revalidatePath('/dashboard')
  return { ok: resolved ? 'Marked resolved.' : 'Status updated.' }
}

/**
 * Add to the thread.
 *
 * Managers and the tenant who lives in the unit both post here — the comment
 * trail is what turns a status field into an actual conversation about a leak.
 */
export async function addComment(
  _prev: MaintState,
  formData: FormData,
): Promise<MaintState> {
  const parsed = z
    .object({
      id: z.string().uuid(),
      body: z.string().trim().min(1, 'Write something first.').max(2000),
    })
    .safeParse({ id: formData.get('id'), body: formData.get('body') })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Write something first.' }
  }

  // Either role may comment, but only on a request they can legitimately see.
  let userId: string
  let allowed: boolean

  const asTenant = formData.get('as') === 'tenant'
  if (asTenant) {
    const t = await requireTenant()
    userId = t.userId
    const [row] = (await sql`
      SELECT 1 AS hit
      FROM maintenance_requests m
      JOIN leases l ON l.unit_id = m.unit_id AND l.tenant_id = ${t.tenantId}
      WHERE m.id = ${parsed.data.id}
    `) as { hit: number }[]
    allowed = !!row
  } else {
    const ctx = await requireOrg()
    userId = ctx.userId
    const [row] = (await sql`
      SELECT 1 AS hit FROM maintenance_requests
      WHERE id = ${parsed.data.id} AND org_id = ${ctx.orgId}
    `) as { hit: number }[]
    allowed = !!row
  }

  if (!allowed) return { error: 'You cannot comment on that request.' }

  await sql`
    INSERT INTO maintenance_comments (id, request_id, user_id, body)
    VALUES (${randomUUID()}, ${parsed.data.id}, ${userId}, ${parsed.data.body})
  `

  revalidatePath(`/maintenance/${parsed.data.id}`)
  revalidatePath('/portal/maintenance')
  return { ok: 'Posted.' }
}

/** A tenant raises a request against their own unit. */
export async function raiseRequest(
  _prev: MaintState,
  formData: FormData,
): Promise<MaintState> {
  const t = await requireTenant()

  const parsed = z
    .object({
      title: z.string().trim().min(4, 'Give it a short title.').max(140),
      description: z.string().trim().min(10, 'Describe the problem.').max(2000),
      category: z.enum([
        'plumbing', 'electrical', 'carpentry', 'appliance',
        'painting', 'pest_control', 'other',
      ]),
      priority: z.enum(['low', 'medium', 'high', 'emergency']),
    })
    .safeParse({
      title: formData.get('title'),
      description: formData.get('description'),
      category: formData.get('category'),
      priority: formData.get('priority'),
    })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  }

  // The unit comes from the tenant's own active lease, never from the form —
  // otherwise a tenant could file a request against somebody else's flat.
  const [lease] = (await sql`
    SELECT unit_id, org_id FROM leases
    WHERE tenant_id = ${t.tenantId} AND status = 'active'
    ORDER BY start_date DESC LIMIT 1
  `) as { unit_id: string; org_id: string }[]

  if (!lease) return { error: 'No active lease found for your account.' }

  const id = randomUUID()
  await sql`
    WITH req AS (
      INSERT INTO maintenance_requests
        (id, org_id, unit_id, raised_by_user_id, title, description, category, priority)
      VALUES (${id}, ${lease.org_id}, ${lease.unit_id}, ${t.userId},
              ${parsed.data.title}, ${parsed.data.description},
              ${parsed.data.category}::maint_category,
              ${parsed.data.priority}::maint_priority)
      RETURNING id
    )
    INSERT INTO maintenance_comments (id, request_id, user_id, body)
    SELECT ${randomUUID()}, id, ${t.userId}, ${parsed.data.description} FROM req
  `

  revalidatePath('/portal/maintenance')
  revalidatePath('/maintenance')
  revalidatePath('/dashboard')
  return { ok: 'Request raised. Your manager has been notified.' }
}
