import type { TenantCtx } from '../auth'
import { sql } from '../db'
import type { InvoiceStatus, MaintPriority, MaintStatus } from '../types'

export type TenancySummary = {
  tenant_name: string
  property: string
  address: string
  locality: string
  city: string
  unit: string
  bedrooms: number
  sqft: number
  lease_id: string | null
  start_date: string | null
  end_date: string | null
  rent_amount: number | null
  deposit_amount: number | null
  rent_due_day: number | null
  lease_status: string | null
  balance: number
  next_due_date: string | null
  next_due_amount: number | null
  next_invoice_id: string | null
  open_requests: number
  manager_name: string | null
  manager_email: string | null
}

/**
 * Everything the portal home needs, in one query.
 *
 * Scoped by TenantCtx, which can only be built after proving the signed-in
 * user is linked to this tenant record — so there is no way to reach another
 * tenant's ledger by changing an id in the URL.
 */
export async function tenancySummary(
  ctx: TenantCtx,
): Promise<TenancySummary | null> {
  const rows = (await sql`
    WITH lease AS (
      SELECT l.*, u.unit_number, u.bedrooms, u.sqft, u.property_id
      FROM leases l
      JOIN units u ON u.id = l.unit_id
      WHERE l.tenant_id = ${ctx.tenantId}
      ORDER BY
        CASE l.status WHEN 'active' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,
        l.start_date DESC
      LIMIT 1
    )
    SELECT
      t.first_name || ' ' || t.last_name AS tenant_name,
      p.name AS property, p.address, p.locality, p.city,
      lease.unit_number AS unit, lease.bedrooms, lease.sqft,
      lease.id AS lease_id, lease.start_date, lease.end_date,
      lease.rent_amount::float8  AS rent_amount,
      lease.deposit_amount::float8 AS deposit_amount,
      lease.rent_due_day, lease.status::text AS lease_status,
      coalesce((
        SELECT sum(i.amount_due - coalesce((
          SELECT sum(pm.amount) FROM payments pm WHERE pm.invoice_id = i.id
        ), 0))
        FROM invoices i
        WHERE i.lease_id = lease.id AND i.status <> 'paid'
      ), 0)::float8 AS balance,
      -- Keyed off the real balance rather than i.status: a status that has
      -- drifted would otherwise surface a settled invoice as the next payment.
      (SELECT i.due_date FROM invoices i
        WHERE i.lease_id = lease.id
          AND i.amount_due > coalesce((
            SELECT sum(p2.amount) FROM payments p2 WHERE p2.invoice_id = i.id
          ), 0)
        ORDER BY i.due_date LIMIT 1) AS next_due_date,
      (SELECT (i.amount_due - coalesce((
          SELECT sum(p2.amount) FROM payments p2 WHERE p2.invoice_id = i.id
        ), 0))::float8 FROM invoices i
        WHERE i.lease_id = lease.id
          AND i.amount_due > coalesce((
            SELECT sum(p2.amount) FROM payments p2 WHERE p2.invoice_id = i.id
          ), 0)
        ORDER BY i.due_date LIMIT 1) AS next_due_amount,
      (SELECT i.id FROM invoices i
        WHERE i.lease_id = lease.id
          AND i.amount_due > coalesce((
            SELECT sum(p2.amount) FROM payments p2 WHERE p2.invoice_id = i.id
          ), 0)
        ORDER BY i.due_date LIMIT 1) AS next_invoice_id,
      (SELECT count(*) FROM maintenance_requests m
        WHERE m.unit_id = lease.unit_id AND m.status <> 'resolved')::int
        AS open_requests,
      (SELECT u2.full_name FROM org_members om
        JOIN users u2 ON u2.id = om.user_id
        WHERE om.org_id = t.org_id ORDER BY om.role LIMIT 1) AS manager_name,
      (SELECT u2.email FROM org_members om
        JOIN users u2 ON u2.id = om.user_id
        WHERE om.org_id = t.org_id ORDER BY om.role LIMIT 1) AS manager_email
    FROM tenants t
    JOIN lease ON true
    JOIN properties p ON p.id = lease.property_id
    WHERE t.id = ${ctx.tenantId}
  `) as TenancySummary[]
  return rows[0] ?? null
}

export type PortalInvoice = {
  id: string
  period_month: string
  due_date: string
  amount_due: number
  paid: number
  balance: number
  status: InvoiceStatus
}

export async function portalInvoices(
  ctx: TenantCtx,
): Promise<PortalInvoice[]> {
  return (await sql`
    SELECT i.id, i.period_month, i.due_date,
           i.amount_due::float8 AS amount_due,
           coalesce((SELECT sum(amount) FROM payments WHERE invoice_id = i.id), 0)::float8 AS paid,
           (i.amount_due - coalesce((
             SELECT sum(amount) FROM payments WHERE invoice_id = i.id
           ), 0))::float8 AS balance,
           i.status
    FROM invoices i
    JOIN leases l ON l.id = i.lease_id
    WHERE l.tenant_id = ${ctx.tenantId}
    ORDER BY i.period_month DESC
    LIMIT 24
  `) as PortalInvoice[]
}

export type PortalRequest = {
  id: string
  title: string
  description: string
  category: string
  priority: MaintPriority
  status: MaintStatus
  opened_at: string
  closed_at: string | null
  vendor: string | null
  comments: number
}

export async function portalRequests(
  ctx: TenantCtx,
): Promise<PortalRequest[]> {
  return (await sql`
    SELECT m.id, m.title, m.description, m.category::text AS category,
           m.priority, m.status, m.opened_at, m.closed_at,
           v.name AS vendor,
           (SELECT count(*) FROM maintenance_comments c
             WHERE c.request_id = m.id)::int AS comments
    FROM maintenance_requests m
    JOIN leases l ON l.unit_id = m.unit_id AND l.tenant_id = ${ctx.tenantId}
    LEFT JOIN vendors v ON v.id = m.vendor_id
    ORDER BY
      CASE m.status WHEN 'resolved' THEN 1 ELSE 0 END,
      m.opened_at DESC
  `) as PortalRequest[]
}
