'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireTenant } from '../auth'
import { capturePayment, createOrder, verifySignature } from '../payments-mock'
import { findTenantInvoice, insertPayment } from '../repos/payments'

export type PayState = {
  error?: string
  ok?: string
  paymentId?: string
} | null

const paySchema = z.object({
  invoiceId: z.string().uuid(),
  method: z.enum(['upi', 'card', 'neft']),
  amount: z.coerce.number().positive().optional(),
})

/**
 * Pay rent from the resident portal.
 *
 * Mocked at the Razorpay seam (see lib/payments-mock.ts) — no money moves — but
 * everything around it is real: the invoice is resolved through the tenant's
 * own lease, the amount is clamped to what is actually outstanding, and the
 * invoice status is re-derived from the payments table by the same code the
 * manager's path uses.
 */
export async function payRent(
  _prev: PayState,
  formData: FormData,
): Promise<PayState> {
  const ctx = await requireTenant()

  const parsed = paySchema.safeParse({
    invoiceId: formData.get('invoiceId'),
    method: formData.get('method'),
    amount: formData.get('amount') || undefined,
  })
  if (!parsed.success) return { error: 'Pick an amount and a payment method.' }

  // Scoped through the lease: a tenant cannot pay — or probe — someone else's
  // invoice by changing the id in the request.
  const invoice = await findTenantInvoice(ctx.tenantId, parsed.data.invoiceId)
  if (!invoice) return { error: 'That invoice is not on your tenancy.' }
  if (invoice.balance <= 0) return { error: 'That rent is already settled.' }

  const amount = Math.min(parsed.data.amount ?? invoice.balance, invoice.balance)
  if (amount <= 0) return { error: 'Enter an amount greater than zero.' }

  const order = createOrder(amount)
  const result = capturePayment(order, parsed.data.method)

  // In the real integration this is the line that stops someone crediting
  // themselves with a payment that never happened.
  if (!verifySignature(result)) {
    return { error: 'Payment could not be verified. Nothing has been charged.' }
  }

  await insertPayment(invoice.org_id, invoice.id, {
    amount,
    // Razorpay reports UPI and cards; NEFT is a bank transfer the tenant
    // confirms afterwards. All three map onto the existing enum.
    method: parsed.data.method,
    paidOn: new Date().toISOString().slice(0, 10),
    reference: result.paymentId,
  })

  revalidatePath('/portal')
  revalidatePath('/portal/payments')
  revalidatePath('/rent')
  revalidatePath('/dashboard')

  return {
    ok: `Paid ₹${Math.round(amount).toLocaleString('en-IN')}`,
    paymentId: result.paymentId,
  }
}
