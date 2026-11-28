import type { OrgCtx } from '../auth'
import { sql } from '../db'
import type { MaintCategory, MaintPriority, MaintStatus } from '../types'

export type RequestRow = {
  id: string
  title: string
  category: MaintCategory
  priority: MaintPriority
  status: MaintStatus
  opened_at: string
  closed_at: string | null
  cost: number | null
  unit: string
  property: string
  vendor: string | null
  comments: number
}

export type RequestDetail = RequestRow & {
  description: string
  unit_id: string
  vendor_id: string | null
  raised_by: string | null
  tenant: string | null
}

export type CommentRow = {
  id: string
  body: string
  created_at: string
  author: string | null
}

export type VendorRow = {
  id: string
  name: string
  trade: MaintCategory
  phone: string | null
  email: string | null
  jobs: number
}

export async function listRequests(
  ctx: OrgCtx,
  filters: { status?: string; priority?: string; q?: string } = {},
): Promise<RequestRow[]> {
  const q = filters.q?.trim() ? `%${filters.q.trim()}%` : null
  const status = filters.status && filters.status !== 'all' ? filters.status : null
  const urgentOnly = filters.priority === 'urgent'

  return (await sql`
    SELECT m.id, m.title, m.category, m.priority, m.status,
           m.opened_at, m.closed_at, m.cost::float8 AS cost,
           u.unit_number AS unit, p.name AS property,
           v.name AS vendor,
           (SELECT count(*) FROM maintenance_comments c
             WHERE c.request_id = m.id)::int AS comments
    FROM maintenance_requests m
    JOIN units u      ON u.id = m.unit_id
    JOIN properties p ON p.id = u.property_id
    LEFT JOIN vendors v ON v.id = m.vendor_id
    WHERE m.org_id = ${ctx.orgId}
      AND (${status}::text IS NULL OR m.status::text = ${status})
      AND (${urgentOnly} = false OR m.priority IN ('high','emergency'))
      AND (${q}::text IS NULL OR m.title ILIKE ${q} OR p.name ILIKE ${q})
    ORDER BY
      CASE m.status WHEN 'resolved' THEN 1 ELSE 0 END,
      CASE m.priority
        WHEN 'emergency' THEN 0 WHEN 'high' THEN 1
        WHEN 'medium' THEN 2 ELSE 3 END,
      m.opened_at DESC
    LIMIT 120
  `) as RequestRow[]
}

export async function maintenanceCounts(ctx: OrgCtx) {
  const [row] = (await sql`
    SELECT
      count(*) FILTER (WHERE status = 'open')::int AS open,
      count(*) FILTER (WHERE status = 'assigned')::int AS assigned,
      count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
      count(*) FILTER (WHERE status = 'resolved')::int AS resolved,
      count(*) FILTER (WHERE status <> 'resolved'
        AND priority IN ('high','emergency'))::int AS urgent,
      coalesce(avg(EXTRACT(epoch FROM (closed_at - opened_at)) / 86400)
        FILTER (WHERE closed_at IS NOT NULL), 0)::float8 AS avg_days
    FROM maintenance_requests WHERE org_id = ${ctx.orgId}
  `) as {
    open: number
    assigned: number
    in_progress: number
    resolved: number
    urgent: number
    avg_days: number
  }[]
  return row
}

export async function getRequest(
  ctx: OrgCtx,
  id: string,
): Promise<RequestDetail | null> {
  const rows = (await sql`
    SELECT m.id, m.title, m.description, m.category, m.priority, m.status,
           m.opened_at, m.closed_at, m.cost::float8 AS cost,
           m.unit_id, m.vendor_id,
           u.unit_number AS unit, p.name AS property,
           v.name AS vendor,
           ru.full_name AS raised_by,
           (SELECT t.first_name || ' ' || t.last_name
              FROM leases l JOIN tenants t ON t.id = l.tenant_id
              WHERE l.unit_id = m.unit_id AND l.status = 'active'
              LIMIT 1) AS tenant,
           0 AS comments
    FROM maintenance_requests m
    JOIN units u      ON u.id = m.unit_id
    JOIN properties p ON p.id = u.property_id
    LEFT JOIN vendors v ON v.id = m.vendor_id
    LEFT JOIN users ru  ON ru.id = m.raised_by_user_id
    WHERE m.id = ${id} AND m.org_id = ${ctx.orgId}
  `) as RequestDetail[]
  return rows[0] ?? null
}

export async function requestComments(id: string): Promise<CommentRow[]> {
  return (await sql`
    SELECT c.id, c.body, c.created_at, u.full_name AS author
    FROM maintenance_comments c
    LEFT JOIN users u ON u.id = c.user_id
    WHERE c.request_id = ${id}
    ORDER BY c.created_at
  `) as CommentRow[]
}

export async function listVendors(
  ctx: OrgCtx,
  trade?: MaintCategory,
): Promise<VendorRow[]> {
  return (await sql`
    SELECT v.id, v.name, v.trade, v.phone, v.email,
           (SELECT count(*) FROM maintenance_requests m
             WHERE m.vendor_id = v.id)::int AS jobs
    FROM vendors v
    WHERE v.org_id = ${ctx.orgId}
      AND (${trade ?? null}::text IS NULL OR v.trade::text = ${trade ?? null})
    ORDER BY v.trade, v.name
  `) as VendorRow[]
}
