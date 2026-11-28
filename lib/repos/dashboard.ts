import type { OrgCtx } from '../auth'
import { sql } from '../db'
import type { MaintPriority } from '../types'

export type OverdueRow = {
  id: string
  tenant: string
  unit: string
  property: string
  amount: number
  due_date: string
  days_late: number
}

export type DueSoonRow = {
  id: string
  tenant: string
  unit: string
  property: string
  amount: number
  due_date: string
}

export type ExpiringRow = {
  id: string
  tenant: string
  unit: string
  property: string
  end_date: string
  rent: number
}

export type WorkOrderRow = {
  id: string
  title: string
  unit: string
  property: string
  priority: MaintPriority
  opened_at: string
}

export type VacantRow = {
  id: string
  unit: string
  property: string
  bedrooms: number
  market_rent: number
  listed: boolean
}

export type ActionCenter = {
  units_total: number
  units_occupied: number
  units_vacant: number
  occupancy_pct: number
  active_leases: number
  mrr: number
  billed_this_month: number
  collected_this_month: number
  overdue_count: number
  overdue_amount: number
  open_work_orders: number
  urgent_work_orders: number
  overdue: OverdueRow[]
  due_soon: DueSoonRow[]
  expiring: ExpiringRow[]
  urgent: WorkOrderRow[]
  vacant: VacantRow[]
}

/**
 * The entire action center in a single round trip.
 *
 * Six separate queries would render six separate loading states and pop in six
 * times — which is the most common way a dashboard stops feeling fast. The
 * CTEs below each answer one tile, and `json_build_object` assembles them into
 * one row.
 *
 * Takes an OrgCtx, so it cannot be called without proven org membership.
 */
export async function getActionCenter(ctx: OrgCtx): Promise<ActionCenter> {
  const [row] = (await sql`
    WITH
    unit_stats AS (
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE status = 'occupied')::int AS occupied,
        count(*) FILTER (WHERE status = 'vacant')::int AS vacant
      FROM units WHERE org_id = ${ctx.orgId}
    ),
    lease_stats AS (
      SELECT
        count(*)::int AS active,
        coalesce(sum(rent_amount), 0)::float8 AS mrr
      FROM leases WHERE org_id = ${ctx.orgId} AND status = 'active'
    ),
    month_money AS (
      SELECT
        coalesce(sum(i.amount_due), 0)::float8 AS billed,
        coalesce((
          SELECT sum(p.amount) FROM payments p
          WHERE p.org_id = ${ctx.orgId}
            AND date_trunc('month', p.paid_on) = date_trunc('month', current_date)
        ), 0)::float8 AS collected
      FROM invoices i
      WHERE i.org_id = ${ctx.orgId}
        AND i.period_month = date_trunc('month', current_date)::date
    ),
    overdue_stats AS (
      SELECT
        count(*)::int AS n,
        coalesce(sum(amount_due), 0)::float8 AS amount
      FROM invoices
      WHERE org_id = ${ctx.orgId} AND status = 'overdue'
    ),
    wo_stats AS (
      SELECT
        count(*) FILTER (WHERE status <> 'resolved')::int AS open,
        count(*) FILTER (
          WHERE status <> 'resolved' AND priority IN ('high','emergency')
        )::int AS urgent
      FROM maintenance_requests WHERE org_id = ${ctx.orgId}
    ),
    overdue_list AS (
      SELECT json_agg(x) AS rows FROM (
        SELECT i.id,
               t.first_name || ' ' || t.last_name AS tenant,
               u.unit_number AS unit, p.name AS property,
               i.amount_due::float8 AS amount, i.due_date,
               (current_date - i.due_date)::int AS days_late
        FROM invoices i
        JOIN leases l     ON l.id = i.lease_id
        JOIN units u      ON u.id = l.unit_id
        JOIN properties p ON p.id = u.property_id
        JOIN tenants t    ON t.id = l.tenant_id
        WHERE i.org_id = ${ctx.orgId} AND i.status = 'overdue'
        ORDER BY i.due_date
        LIMIT 6
      ) x
    ),
    due_soon_list AS (
      SELECT json_agg(x) AS rows FROM (
        SELECT i.id,
               t.first_name || ' ' || t.last_name AS tenant,
               u.unit_number AS unit, p.name AS property,
               i.amount_due::float8 AS amount, i.due_date
        FROM invoices i
        JOIN leases l     ON l.id = i.lease_id
        JOIN units u      ON u.id = l.unit_id
        JOIN properties p ON p.id = u.property_id
        JOIN tenants t    ON t.id = l.tenant_id
        WHERE i.org_id = ${ctx.orgId}
          AND i.status IN ('open','partial')
          AND i.due_date BETWEEN current_date AND current_date + 7
        ORDER BY i.due_date
        LIMIT 6
      ) x
    ),
    expiring_list AS (
      SELECT json_agg(x) AS rows FROM (
        SELECT l.id,
               t.first_name || ' ' || t.last_name AS tenant,
               u.unit_number AS unit, p.name AS property,
               l.end_date, l.rent_amount::float8 AS rent
        FROM leases l
        JOIN units u      ON u.id = l.unit_id
        JOIN properties p ON p.id = u.property_id
        JOIN tenants t    ON t.id = l.tenant_id
        WHERE l.org_id = ${ctx.orgId} AND l.status = 'active'
          AND l.end_date BETWEEN current_date AND current_date + 60
        ORDER BY l.end_date
        LIMIT 6
      ) x
    ),
    urgent_list AS (
      SELECT json_agg(x) AS rows FROM (
        SELECT m.id, m.title, u.unit_number AS unit, p.name AS property,
               m.priority, m.opened_at
        FROM maintenance_requests m
        JOIN units u      ON u.id = m.unit_id
        JOIN properties p ON p.id = u.property_id
        WHERE m.org_id = ${ctx.orgId}
          AND m.status <> 'resolved'
          AND m.priority IN ('high','emergency')
        ORDER BY
          CASE m.priority WHEN 'emergency' THEN 0 ELSE 1 END,
          m.opened_at
        LIMIT 6
      ) x
    ),
    vacant_list AS (
      SELECT json_agg(x) AS rows FROM (
        SELECT u.id, u.unit_number AS unit, p.name AS property,
               u.bedrooms, u.market_rent::float8 AS market_rent,
               EXISTS (
                 SELECT 1 FROM listings lst
                 WHERE lst.unit_id = u.id AND lst.status = 'published'
               ) AS listed
        FROM units u
        JOIN properties p ON p.id = u.property_id
        WHERE u.org_id = ${ctx.orgId} AND u.status = 'vacant'
        ORDER BY u.market_rent DESC
        LIMIT 6
      ) x
    )
    SELECT json_build_object(
      'units_total',        us.total,
      'units_occupied',     us.occupied,
      'units_vacant',       us.vacant,
      'occupancy_pct',      CASE WHEN us.total = 0 THEN 0
                                 ELSE round(100.0 * us.occupied / us.total)::int END,
      'active_leases',      ls.active,
      'mrr',                ls.mrr,
      'billed_this_month',  mm.billed,
      'collected_this_month', mm.collected,
      'overdue_count',      os.n,
      'overdue_amount',     os.amount,
      'open_work_orders',   ws.open,
      'urgent_work_orders', ws.urgent,
      'overdue',            coalesce(ol.rows, '[]'::json),
      'due_soon',           coalesce(dl.rows, '[]'::json),
      'expiring',           coalesce(el.rows, '[]'::json),
      'urgent',             coalesce(ul.rows, '[]'::json),
      'vacant',             coalesce(vl.rows, '[]'::json)
    ) AS data
    FROM unit_stats us, lease_stats ls, month_money mm,
         overdue_stats os, wo_stats ws,
         overdue_list ol, due_soon_list dl, expiring_list el,
         urgent_list ul, vacant_list vl
  `) as { data: ActionCenter }[]

  return row.data
}
