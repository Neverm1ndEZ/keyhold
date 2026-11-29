import { randomUUID } from 'node:crypto'
import { sql } from '../db'
import type { PaymentMethod } from '../types'

export type PayableInvoice = {
  id: string
  org_id: string
  amount_due: number
  paid: number
  balance: number
  due_date: string
  period_month: string
}

/**
 * An invoice the given tenant is allowed to pay.
 *
 * Scoped through the lease, so a tenant cannot settle — or even see — an
 * invoice that is not theirs by putting someone else's id in the request.
 */
export async function findTenantInvoice(
  tenantId: string,
  invoiceId: string,
): Promise<PayableInvoice | null> {
  const rows = (await sql`
    SELECT i.id, i.org_id, i.due_date, i.period_month,
           i.amount_due::float8 AS amount_due,
           coalesce((SELECT sum(amount) FROM payments WHERE invoice_id = i.id), 0)::float8 AS paid,
           (i.amount_due - coalesce((
             SELECT sum(amount) FROM payments WHERE invoice_id = i.id
           ), 0))::float8 AS balance
    FROM invoices i
    JOIN leases l ON l.id = i.lease_id
    WHERE i.id = ${invoiceId} AND l.tenant_id = ${tenantId}
  `) as PayableInvoice[]
  return rows[0] ?? null
}

export async function findOrgInvoice(
  orgId: string,
  invoiceId: string,
): Promise<PayableInvoice | null> {
  const rows = (await sql`
    SELECT i.id, i.org_id, i.due_date, i.period_month,
           i.amount_due::float8 AS amount_due,
           coalesce((SELECT sum(amount) FROM payments WHERE invoice_id = i.id), 0)::float8 AS paid,
           (i.amount_due - coalesce((
             SELECT sum(amount) FROM payments WHERE invoice_id = i.id
           ), 0))::float8 AS balance
    FROM invoices i
    WHERE i.id = ${invoiceId} AND i.org_id = ${orgId}
  `) as PayableInvoice[]
  return rows[0] ?? null
}

/**
 * Insert a payment and re-derive the invoice status in one statement.
 *
 * Shared by the manager recording a transfer and the tenant paying through the
 * portal. Two copies of this would eventually disagree about what "partial"
 * means, and the status would stop matching the money.
 */
export async function insertPayment(
  orgId: string,
  invoiceId: string,
  input: {
    amount: number
    method: PaymentMethod
    paidOn: string
    reference?: string | null
  },
): Promise<void> {
  await sql`
    WITH ins AS (
      INSERT INTO payments (id, org_id, invoice_id, paid_on, amount, method, reference)
      VALUES (${randomUUID()}, ${orgId}, ${invoiceId}, ${input.paidOn},
              ${input.amount}, ${input.method}::payment_method,
              ${input.reference ?? null})
      RETURNING invoice_id, amount
    ),
    -- Every sub-statement in a WITH sees the same snapshot, so re-reading
    -- the payments table here does NOT include the row being inserted above. Summing
    -- the prior payments and adding the new amount is what makes the status
    -- reflect the money that now exists; without it the invoice stays one
    -- payment behind and a settled month still reads as partial.
    totals AS (
      SELECT i.id, i.amount_due, i.due_date,
             coalesce((
               SELECT sum(p.amount) FROM payments p WHERE p.invoice_id = i.id
             ), 0) + ins.amount AS paid
      FROM invoices i
      JOIN ins ON ins.invoice_id = i.id
    )
    UPDATE invoices i
    SET status = CASE
      WHEN t.paid >= t.amount_due   THEN 'paid'::invoice_status
      WHEN t.paid > 0               THEN 'partial'::invoice_status
      WHEN t.due_date < current_date THEN 'overdue'::invoice_status
      ELSE 'open'::invoice_status
    END
    FROM totals t
    WHERE i.id = t.id
  `
}
