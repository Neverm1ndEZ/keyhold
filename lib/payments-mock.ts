import { randomBytes } from 'node:crypto'

/**
 * A stand-in for Razorpay.
 *
 * Razorpay rather than Stripe because this is an India-first app: Stripe has no
 * real UPI support and UPI is how rent actually gets paid here.
 *
 * The shape mirrors the real integration — create an order server-side, hand
 * the id to a checkout widget, then verify a signed payment id on the way back
 * — so swapping in the live SDK replaces this module and nothing else. What is
 * missing is precisely the part that needs a merchant account: no money moves,
 * and the signature below is not a real HMAC of a real secret.
 */

export type MockOrder = {
  orderId: string
  amount: number
  currency: 'INR'
  /** Razorpay works in paise; keeping that here avoids a rounding surprise later. */
  amountInPaise: number
}

export type MockPaymentResult = {
  paymentId: string
  orderId: string
  signature: string
  method: 'upi' | 'card' | 'neft'
}

const id = (prefix: string) => `${prefix}_${randomBytes(8).toString('hex')}`

export function createOrder(amountInRupees: number): MockOrder {
  return {
    orderId: id('order'),
    amount: amountInRupees,
    currency: 'INR',
    amountInPaise: Math.round(amountInRupees * 100),
  }
}

export function capturePayment(
  order: MockOrder,
  method: MockPaymentResult['method'],
): MockPaymentResult {
  return {
    paymentId: id('pay'),
    orderId: order.orderId,
    signature: id('sig'),
    method,
  }
}

/**
 * Where signature verification would go.
 *
 * The real version is an HMAC-SHA256 of `order_id|payment_id` against the key
 * secret, and skipping it is how people get charged nothing and credited
 * anyway. Left as an explicit, named no-op rather than silently absent.
 */
export function verifySignature(result: MockPaymentResult): boolean {
  return result.paymentId.startsWith('pay_') && result.orderId.startsWith('order_')
}
