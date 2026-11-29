'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireTenant } from '../auth'
import { capturePayment, createOrder, verifySignature } from '../payments-mock'
import { findTenantInvoice, insertPayment } from '../repos/payments'

export type OrderState = {
  error?: string
  order?: { orderId: string; amount: number; amountInPaise: number }
} | null

export type PayState = {
  error?: string
  ok?: string
  paymentId?: string
} | null

const orderSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive().optional(),
})

/**
 * Step one of the Razorpay shape: create an order server-side.
 *
 * The real integration does exactly this — the client never decides what is
 * owed, it receives an order id for an amount the server computed. Keeping
 * that split here means swapping in the live SDK changes which function builds
 * the order, not who is trusted to set the price.
 */
export async function createRentOrder(
  _prev: OrderState,
  formData: FormData,
): Promise<OrderState> {
  const ctx = await requireTenant()

  const parsed = orderSchema.safeParse({
    invoiceId: formData.get('invoiceId'),
    amount: formData.get('amount') || undefined,
  })
  if (!parsed.success) return { error: 'Enter a valid amount.' }

  const invoice = await findTenantInvoice(ctx.tenantId, parsed.data.invoiceId)
  if (!invoice) return { error: 'That invoice is not on your tenancy.' }
  if (invoice.balance <= 0) return { error: 'That rent is already settled.' }

  const amount = Math.min(parsed.data.amount ?? invoice.balance, invoice.balance)
  if (amount <= 0) return { error: 'Enter an amount greater than zero.' }

  const order = createOrder(amount)
  return {
    order: {
      orderId: order.orderId,
      amount: order.amount,
      amountInPaise: order.amountInPaise,
    },
  }
}

const paySchema = z.object({
  invoiceId: z.string().uuid(),
  orderId: z.string().startsWith('order_'),
  method: z.enum(['upi', 'card', 'neft']),
  amount: z.coerce.number().positive(),
})

/**
 * Steps two and three: capture against the order, then verify before crediting.
 *
 * Mocked at the gateway seam (lib/payments-mock.ts) — no money moves — but the
 * amount is re-derived and re-clamped here rather than trusted from the form,
 * because a client that can name its own payment amount is the whole problem.
 */
export async function payRent(
  _prev: PayState,
  formData: FormData,
): Promise<PayState> {
  const ctx = await requireTenant()

  const parsed = paySchema.safeParse({
    invoiceId: formData.get('invoiceId'),
    orderId: formData.get('orderId'),
    method: formData.get('method'),
    amount: formData.get('amount'),
  })
  if (!parsed.success) return { error: 'That payment could not be completed.' }

  const invoice = await findTenantInvoice(ctx.tenantId, parsed.data.invoiceId)
  if (!invoice) return { error: 'That invoice is not on your tenancy.' }
  if (invoice.balance <= 0) return { error: 'That rent is already settled.' }

  const amount = Math.min(parsed.data.amount, invoice.balance)
  if (amount <= 0) return { error: 'Enter an amount greater than zero.' }

  const result = capturePayment(
    { orderId: parsed.data.orderId, amount, currency: 'INR', amountInPaise: Math.round(amount * 100) },
    parsed.data.method,
  )

  // The real version HMACs order_id|payment_id against the key secret. Skipping
  // it is how someone gets credited for a payment that never happened.
  if (!verifySignature(result)) {
    return { error: 'Payment could not be verified. Nothing has been charged.' }
  }

  await insertPayment(invoice.org_id, invoice.id, {
    amount,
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
