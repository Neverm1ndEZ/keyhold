import type { OrgCtx } from '../auth'
import { sql } from '../db'
import type { LeaseStatus } from '../types'

export type LeaseRow = {
  id: string
  tenant: string
  tenant_id: string
  unit: string
  property: string
  start_date: string
  end_date: string
  rent_amount: number
  deposit_amount: number
  rent_due_day: number
  status: LeaseStatus
  days_to_end: number
  outstanding: number
}

export async function listLeases(
  ctx: OrgCtx,
  filters: { status?: string; filter?: string; q?: string } = {},
): Promise<LeaseRow[]> {
  const q = filters.q?.trim() ? `%${filters.q.trim()}%` : null
  const status = filters.status && filters.status !== 'all' ? filters.status : null
  const expiringOnly = filters.filter === 'expiring'

  return (await sql`
    SELECT l.id,
           t.first_name || ' ' || t.last_name AS tenant, t.id AS tenant_id,
           u.unit_number AS unit, p.name AS property,
           l.start_date, l.end_date,
           l.rent_amount::float8 AS rent_amount,
           l.deposit_amount::float8 AS deposit_amount,
           l.rent_due_day, l.status,
           (l.end_date - current_date)::int AS days_to_end,
           coalesce((
             SELECT sum(i.amount_due - coalesce((
               SELECT sum(pm.amount) FROM payments pm WHERE pm.invoice_id = i.id
             ), 0))
             FROM invoices i WHERE i.lease_id = l.id AND i.status <> 'paid'
           ), 0)::float8 AS outstanding
    FROM leases l
    JOIN units u      ON u.id = l.unit_id
    JOIN properties p ON p.id = u.property_id
    JOIN tenants t    ON t.id = l.tenant_id
    WHERE l.org_id = ${ctx.orgId}
      AND (${status}::text IS NULL OR l.status::text = ${status})
      AND (${expiringOnly} = false
           OR (l.status = 'active'
               AND l.end_date BETWEEN current_date AND current_date + 60))
      AND (${q}::text IS NULL
           OR (t.first_name || ' ' || t.last_name) ILIKE ${q}
           OR p.name ILIKE ${q})
    ORDER BY
      CASE l.status WHEN 'active' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,
      l.end_date
    LIMIT 200
  `) as LeaseRow[]
}

export async function leaseCounts(ctx: OrgCtx) {
  const [row] = (await sql`
    SELECT
      count(*) FILTER (WHERE status = 'active')::int AS active,
      count(*) FILTER (WHERE status = 'upcoming')::int AS upcoming,
      count(*) FILTER (WHERE status = 'ended')::int AS ended,
      count(*) FILTER (
        WHERE status = 'active'
          AND end_date BETWEEN current_date AND current_date + 60
      )::int AS expiring
    FROM leases WHERE org_id = ${ctx.orgId}
  `) as {
    active: number
    upcoming: number
    ended: number
    expiring: number
  }[]
  return row
}

export type TenantRow = {
  id: string
  name: string
  email: string
  phone: string | null
  has_login: boolean
  property: string | null
  unit: string | null
  lease_status: LeaseStatus | null
  end_date: string | null
  rent_amount: number | null
  outstanding: number
  open_requests: number
}

/**
 * Tenants with their current tenancy.
 *
 * DISTINCT ON takes the most relevant lease — active first, then the newest —
 * because a tenant who has renewed carries several and the directory should
 * show where they live now.
 */
export async function listTenants(
  ctx: OrgCtx,
  filters: { q?: string } = {},
): Promise<TenantRow[]> {
  const q = filters.q?.trim() ? `%${filters.q.trim()}%` : null
  return (await sql`
    SELECT DISTINCT ON (t.id)
      t.id, t.first_name || ' ' || t.last_name AS name,
      t.email, t.phone,
      (t.user_id IS NOT NULL) AS has_login,
      p.name AS property, u.unit_number AS unit,
      l.status AS lease_status, l.end_date,
      l.rent_amount::float8 AS rent_amount,
      coalesce((
        SELECT sum(i.amount_due - coalesce((
          SELECT sum(pm.amount) FROM payments pm WHERE pm.invoice_id = i.id
        ), 0))
        FROM invoices i WHERE i.lease_id = l.id AND i.status <> 'paid'
      ), 0)::float8 AS outstanding,
      (SELECT count(*) FROM maintenance_requests m
        WHERE m.unit_id = l.unit_id AND m.status <> 'resolved')::int
        AS open_requests
    FROM tenants t
    LEFT JOIN leases l     ON l.tenant_id = t.id
    LEFT JOIN units u      ON u.id = l.unit_id
    LEFT JOIN properties p ON p.id = u.property_id
    WHERE t.org_id = ${ctx.orgId}
      AND (${q}::text IS NULL
           OR (t.first_name || ' ' || t.last_name) ILIKE ${q}
           OR t.email ILIKE ${q})
    ORDER BY t.id,
      CASE l.status WHEN 'active' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,
      l.start_date DESC
  `) as TenantRow[]
}
