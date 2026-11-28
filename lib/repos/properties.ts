import type { OrgCtx } from '../auth'
import { sql } from '../db'
import type { PropertyType, UnitStatus } from '../types'

export type PropertyRow = {
  id: string
  name: string
  locality: string
  city: string
  type: PropertyType
  image_urls: string[]
  units: number
  occupied: number
  vacant: number
  monthly_rent: number
  open_work_orders: number
}

export async function listProperties(
  ctx: OrgCtx,
  filters: { q?: string; city?: string; status?: string } = {},
): Promise<PropertyRow[]> {
  const q = filters.q?.trim() ? `%${filters.q.trim()}%` : null
  return (await sql`
    SELECT p.id, p.name, p.locality, p.city, p.type, p.image_urls,
           count(u.id)::int AS units,
           count(u.id) FILTER (WHERE u.status = 'occupied')::int AS occupied,
           count(u.id) FILTER (WHERE u.status = 'vacant')::int AS vacant,
           coalesce(sum(l.rent_amount) FILTER (WHERE l.status = 'active'), 0)::float8
             AS monthly_rent,
           (SELECT count(*) FROM maintenance_requests m
             JOIN units mu ON mu.id = m.unit_id
             WHERE mu.property_id = p.id AND m.status <> 'resolved')::int
             AS open_work_orders
    FROM properties p
    LEFT JOIN units u  ON u.property_id = p.id
    LEFT JOIN leases l ON l.unit_id = u.id AND l.status = 'active'
    WHERE p.org_id = ${ctx.orgId}
      AND (${q}::text IS NULL OR p.name ILIKE ${q} OR p.locality ILIKE ${q} OR p.city ILIKE ${q})
      AND (${filters.city ?? null}::text IS NULL OR p.city = ${filters.city ?? null})
    GROUP BY p.id
    HAVING (${filters.status ?? null}::text IS NULL
            OR (${filters.status ?? null} = 'vacant'
                AND count(u.id) FILTER (WHERE u.status = 'vacant') > 0))
    ORDER BY p.name
  `) as PropertyRow[]
}

export type PropertyDetail = {
  id: string
  name: string
  address: string
  locality: string
  city: string
  state: string
  pincode: string
  type: PropertyType
  year_built: number | null
  image_urls: string[]
}

export type UnitRow = {
  id: string
  unit_number: string
  bedrooms: number
  bathrooms: number
  sqft: number
  market_rent: number
  status: UnitStatus
  tenant: string | null
  lease_id: string | null
  lease_end: string | null
  rent_amount: number | null
  listing_id: string | null
  listing_status: string | null
}

export async function getProperty(
  ctx: OrgCtx,
  id: string,
): Promise<PropertyDetail | null> {
  const rows = (await sql`
    SELECT id, name, address, locality, city, state, pincode, type,
           year_built, image_urls
    FROM properties WHERE id = ${id} AND org_id = ${ctx.orgId}
  `) as PropertyDetail[]
  return rows[0] ?? null
}

/**
 * Units with their current lease and any live listing.
 *
 * DISTINCT ON picks the newest lease per unit: a unit that has been re-let
 * carries several, and the tenant you want is the current one.
 */
export async function listUnits(
  ctx: OrgCtx,
  propertyId: string,
): Promise<UnitRow[]> {
  return (await sql`
    SELECT DISTINCT ON (u.id)
      u.id, u.unit_number, u.bedrooms, u.bathrooms, u.sqft,
      u.market_rent::float8 AS market_rent, u.status,
      CASE WHEN l.id IS NULL THEN NULL
           ELSE t.first_name || ' ' || t.last_name END AS tenant,
      l.id AS lease_id, l.end_date AS lease_end,
      l.rent_amount::float8 AS rent_amount,
      lst.id AS listing_id, lst.status::text AS listing_status
    FROM units u
    LEFT JOIN leases l ON l.unit_id = u.id AND l.status = 'active'
    LEFT JOIN tenants t ON t.id = l.tenant_id
    LEFT JOIN listings lst ON lst.unit_id = u.id AND lst.status = 'published'
    WHERE u.org_id = ${ctx.orgId} AND u.property_id = ${propertyId}
    ORDER BY u.id, l.start_date DESC NULLS LAST
  `) as UnitRow[]
}

export async function propertyFinancials(ctx: OrgCtx, propertyId: string) {
  const [row] = (await sql`
    SELECT
      coalesce((
        SELECT sum(p.amount) FROM payments p
        JOIN invoices i ON i.id = p.invoice_id
        JOIN leases l   ON l.id = i.lease_id
        JOIN units u    ON u.id = l.unit_id
        WHERE u.property_id = ${propertyId} AND p.org_id = ${ctx.orgId}
          AND p.paid_on >= current_date - 365
      ), 0)::float8 AS collected_12m,
      coalesce((
        SELECT sum(e.amount) FROM expenses e
        WHERE e.property_id = ${propertyId} AND e.org_id = ${ctx.orgId}
          AND e.incurred_on >= current_date - 365
      ), 0)::float8 AS expenses_12m
  `) as { collected_12m: number; expenses_12m: number }[]
  return { ...row, noi_12m: row.collected_12m - row.expenses_12m }
}

export async function orgCities(ctx: OrgCtx): Promise<string[]> {
  const rows = (await sql`
    SELECT DISTINCT city FROM properties WHERE org_id = ${ctx.orgId} ORDER BY city
  `) as { city: string }[]
  return rows.map((r) => r.city)
}
