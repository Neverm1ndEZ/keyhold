'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireOrg } from '../auth'
import { sql } from '../db'
import { findOrgInvoice, insertPayment } from '../repos/payments'

export type RentState = {
  error?: string
  ok?: string
} | null

const paymentSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive('Enter an amount greater than zero.'),
  method: z.enum(['upi', 'neft', 'card', 'cash', 'cheque']),
  reference: z.string().trim().max(60).optional(),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date.'),
})

/**
 * Record a payment and re-derive the invoice status.
 *
 * Status is recomputed from the sum of payments in the same statement that
 * inserts one, so a part payment can never leave an invoice marked `paid` —
 * and the two can never disagree, because only one of them is authoritative.
 */
export async function recordPayment(
  _prev: RentState,
  formData: FormData,
): Promise<RentState> {
  const ctx = await requireOrg()

  const parsed = paymentSchema.safeParse({
    invoiceId: formData.get('invoiceId'),
    amount: formData.get('amount'),
    method: formData.get('method'),
    reference: formData.get('reference') || undefined,
    paidOn: formData.get('paidOn'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  }
  const { invoiceId, amount, method, reference, paidOn } = parsed.data

  const invoice = await findOrgInvoice(ctx.orgId, invoiceId)
  if (!invoice) return { error: 'That invoice is not in this portfolio.' }

  const outstanding = invoice.balance
  if (amount > outstanding + 0.5) {
    return {
      error: `That is more than the ₹${Math.round(outstanding).toLocaleString('en-IN')} still outstanding.`,
    }
  }

  await insertPayment(ctx.orgId, invoiceId, {
    amount,
    method,
    paidOn,
    reference: reference ?? null,
  })

  revalidatePath('/rent')
  revalidatePath('/dashboard')
  revalidatePath('/portal')
  return { ok: 'Payment recorded.' }
}

/**
 * Generate this month's rent for every active lease.
 *
 * `UNIQUE (lease_id, period_month)` plus ON CONFLICT DO NOTHING makes this
 * idempotent, so the button is safe to press twice — which someone always does.
 */
export async function generateInvoices(): Promise<RentState> {
  const ctx = await requireOrg()

  const rows = (await sql`
    INSERT INTO invoices (id, org_id, lease_id, period_month, due_date, amount_due, status)
    SELECT
      gen_random_uuid(), l.org_id, l.id,
      date_trunc('month', current_date)::date,
      (date_trunc('month', current_date) + (l.rent_due_day - 1) * interval '1 day')::date,
      l.rent_amount,
      CASE
        WHEN (date_trunc('month', current_date) + (l.rent_due_day - 1) * interval '1 day')::date
             < current_date THEN 'overdue'::invoice_status
        ELSE 'open'::invoice_status
      END
    FROM leases l
    WHERE l.org_id = ${ctx.orgId}
      AND l.status = 'active'
      AND l.start_date <= current_date
      AND l.end_date >= date_trunc('month', current_date)::date
    ON CONFLICT (lease_id, period_month) DO NOTHING
    RETURNING id
  `) as { id: string }[]

  revalidatePath('/rent')
  revalidatePath('/dashboard')

  return {
    ok:
      rows.length === 0
        ? 'Already generated — nothing new to bill this month.'
        : `Generated ${rows.length} invoice${rows.length === 1 ? '' : 's'}.`,
  }
}
