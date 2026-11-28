import type { OrgCtx } from '../auth'
import { sql } from '../db'
import type { InvoiceStatus } from '../types'

export type InvoiceRow = {
  id: string
  period_month: string
  due_date: string
  amount_due: number
  paid: number
  balance: number
  status: InvoiceStatus
  tenant: string
  tenant_id: string
  unit: string
  property: string
  lease_id: string
  days_late: number
}

export type RentSummary = {
  billed_this_month: number
  collected_this_month: number
  outstanding: number
  bucket_0_30: number
  bucket_31_60: number
  bucket_61_90: number
  bucket_90_plus: number
}

/**
 * Invoices with how much has actually been paid against each.
 *
 * `paid` is summed from the payments table rather than stored on the invoice.
 * Keeping a running total on the charge is the usual shortcut and it cannot
 * represent half now and half on the 20th without going wrong somewhere.
 */
export async function listInvoices(
  ctx: OrgCtx,
  filters: { status?: string; q?: string; page?: number } = {},
): Promise<{ items: InvoiceRow[]; total: number; page: number; totalPages: number }> {
  const page = Math.max(1, filters.page ?? 1)
  const pageSize = 25
  const q = filters.q?.trim() ? `%${filters.q.trim()}%` : null
  const status = filters.status && filters.status !== 'all' ? filters.status : null

  const [countRow] = (await sql`
    SELECT count(*)::int AS n
    FROM invoices i
    JOIN leases l     ON l.id = i.lease_id
    JOIN units u      ON u.id = l.unit_id
    JOIN properties p ON p.id = u.property_id
    JOIN tenants t    ON t.id = l.tenant_id
    WHERE i.org_id = ${ctx.orgId}
      AND (${status}::text IS NULL OR i.status::text = ${status})
      AND (${q}::text IS NULL
           OR (t.first_name || ' ' || t.last_name) ILIKE ${q}
           OR p.name ILIKE ${q} OR u.unit_number ILIKE ${q})
  `) as { n: number }[]

  const items = (await sql`
    SELECT i.id, i.period_month, i.due_date,
           i.amount_due::float8 AS amount_due,
           coalesce(pay.total, 0)::float8 AS paid,
           (i.amount_due - coalesce(pay.total, 0))::float8 AS balance,
           i.status, i.lease_id,
           t.first_name || ' ' || t.last_name AS tenant, t.id AS tenant_id,
           u.unit_number AS unit, p.name AS property,
           GREATEST(0, current_date - i.due_date)::int AS days_late
    FROM invoices i
    JOIN leases l     ON l.id = i.lease_id
    JOIN units u      ON u.id = l.unit_id
    JOIN properties p ON p.id = u.property_id
    JOIN tenants t    ON t.id = l.tenant_id
    LEFT JOIN LATERAL (
      SELECT sum(amount) AS total FROM payments WHERE invoice_id = i.id
    ) pay ON true
    WHERE i.org_id = ${ctx.orgId}
      AND (${status}::text IS NULL OR i.status::text = ${status})
      AND (${q}::text IS NULL
           OR (t.first_name || ' ' || t.last_name) ILIKE ${q}
           OR p.name ILIKE ${q} OR u.unit_number ILIKE ${q})
    ORDER BY i.due_date DESC
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
  `) as InvoiceRow[]

  return {
    items,
    total: countRow.n,
    page,
    totalPages: Math.max(1, Math.ceil(countRow.n / pageSize)),
  }
}

/** Headline figures plus the aging ladder, in one pass. */
export async function rentSummary(ctx: OrgCtx): Promise<RentSummary> {
  const [row] = (await sql`
    WITH outstanding AS (
      SELECT i.id, i.due_date,
             (i.amount_due - coalesce((
               SELECT sum(amount) FROM payments WHERE invoice_id = i.id
             ), 0)) AS balance
      FROM invoices i
      WHERE i.org_id = ${ctx.orgId} AND i.status <> 'paid'
    )
    SELECT
      coalesce((
        SELECT sum(amount_due) FROM invoices
        WHERE org_id = ${ctx.orgId}
          AND period_month = date_trunc('month', current_date)::date
      ), 0)::float8 AS billed_this_month,
      coalesce((
        SELECT sum(amount) FROM payments
        WHERE org_id = ${ctx.orgId}
          AND date_trunc('month', paid_on) = date_trunc('month', current_date)
      ), 0)::float8 AS collected_this_month,
      coalesce(sum(balance), 0)::float8 AS outstanding,
      coalesce(sum(balance) FILTER (
        WHERE current_date - due_date BETWEEN 0 AND 30), 0)::float8 AS bucket_0_30,
      coalesce(sum(balance) FILTER (
        WHERE current_date - due_date BETWEEN 31 AND 60), 0)::float8 AS bucket_31_60,
      coalesce(sum(balance) FILTER (
        WHERE current_date - due_date BETWEEN 61 AND 90), 0)::float8 AS bucket_61_90,
      coalesce(sum(balance) FILTER (
        WHERE current_date - due_date > 90), 0)::float8 AS bucket_90_plus
    FROM outstanding
  `) as RentSummary[]
  return row
}

export type PaymentRow = {
  id: string
  paid_on: string
  amount: number
  method: string
  reference: string | null
}

export async function invoicePayments(
  ctx: OrgCtx,
  invoiceId: string,
): Promise<PaymentRow[]> {
  return (await sql`
    SELECT id, paid_on, amount::float8 AS amount, method, reference
    FROM payments
    WHERE org_id = ${ctx.orgId} AND invoice_id = ${invoiceId}
    ORDER BY paid_on
  `) as PaymentRow[]
}
