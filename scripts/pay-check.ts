import { neon } from '@neondatabase/serverless'
import { config } from 'dotenv'
import { capturePayment, createOrder, verifySignature } from '../lib/payments-mock'
import { findTenantInvoice, insertPayment } from '../lib/repos/payments'

config({ path: '.env.local' })
const sql = neon(process.env.DATABASE_URL!)

let failed = 0
function check(label: string, ok: boolean, detail = '') {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
}

async function main() {
  const [tenant] = (await sql`
    SELECT t.id, t.org_id FROM tenants t
    JOIN users u ON u.id = t.user_id
    WHERE u.email = 'tenant@keyhold.in'
  `) as { id: string; org_id: string }[]
  check('demo tenant is linked to a login', !!tenant)
  if (!tenant) process.exit(1)

  const [target] = (await sql`
    SELECT i.id FROM invoices i
    JOIN leases l ON l.id = i.lease_id
    WHERE l.tenant_id = ${tenant.id} AND i.status <> 'paid'
    ORDER BY i.due_date DESC LIMIT 1
  `) as { id: string }[]
  check('tenant has an unpaid invoice to settle', !!target)
  if (!target) process.exit(1)

  const created: string[] = []

  try {
    console.log('\n-- isolation')
    const [foreign] = (await sql`
      SELECT i.id FROM invoices i
      JOIN leases l ON l.id = i.lease_id
      WHERE l.tenant_id <> ${tenant.id} LIMIT 1
    `) as { id: string }[]
    check(
      "another tenant's invoice is invisible",
      (await findTenantInvoice(tenant.id, foreign.id)) === null,
    )
    check(
      'own invoice resolves',
      (await findTenantInvoice(tenant.id, target.id)) !== null,
    )

    console.log('\n-- mock gateway')
    const order = createOrder(12345)
    check('order id looks like Razorpay', order.orderId.startsWith('order_'))
    check('amount converted to paise', order.amountInPaise === 1234500)
    const captured = capturePayment(order, 'upi')
    check('payment id looks like Razorpay', captured.paymentId.startsWith('pay_'))
    check('signature verifies', verifySignature(captured))
    check(
      'a forged payment id does not',
      !verifySignature({ ...captured, paymentId: 'nope' }),
    )

    console.log('\n-- part payment then settlement')
    const before = (await findTenantInvoice(tenant.id, target.id))!
    console.log(`      (invoice balance ${before.balance}, due ${before.amount_due}, paid ${before.paid})`)
    const half = Math.max(1, Math.floor(before.balance / 2))
    if (before.balance < 2) {
      console.log('skip  invoice too small to split; part-payment path not exercised')
    }

    await insertPayment(before.org_id, before.id, {
      amount: half,
      method: 'upi',
      paidOn: new Date().toISOString().slice(0, 10),
      reference: captured.paymentId,
    })
    created.push(captured.paymentId)

    const mid = (await findTenantInvoice(tenant.id, target.id))!
    const [midRow] = (await sql`
      SELECT status::text FROM invoices WHERE id = ${target.id}
    `) as { status: string }[]
    check('part payment leaves status partial', midRow.status === 'partial', midRow.status)
    check('balance reduced by the amount paid', Math.abs(mid.balance - (before.balance - half)) < 1)

    const second = capturePayment(createOrder(mid.balance), 'card')
    await insertPayment(mid.org_id, mid.id, {
      amount: mid.balance,
      method: 'card',
      paidOn: new Date().toISOString().slice(0, 10),
      reference: second.paymentId,
    })
    created.push(second.paymentId)

    const after = (await findTenantInvoice(tenant.id, target.id))!
    const [afterRow] = (await sql`
      SELECT status::text FROM invoices WHERE id = ${target.id}
    `) as { status: string }[]
    check('settling the rest marks it paid', afterRow.status === 'paid', afterRow.status)
    check('balance is zero', Math.abs(after.balance) < 1, String(after.balance))
    check('payments never exceed the invoice', after.paid <= after.amount_due + 0.5)
  } finally {
    for (const ref of created) {
      await sql`DELETE FROM payments WHERE reference = ${ref}`
    }
    // Re-derive the invoice status from what is left.
    await sql`
      UPDATE invoices i SET status = CASE
        WHEN t.paid >= i.amount_due    THEN 'paid'::invoice_status
        WHEN t.paid > 0                THEN 'partial'::invoice_status
        WHEN i.due_date < current_date THEN 'overdue'::invoice_status
        ELSE 'open'::invoice_status END
      FROM (
        SELECT i2.id, coalesce(sum(p.amount), 0) AS paid
        FROM invoices i2 LEFT JOIN payments p ON p.invoice_id = i2.id
        WHERE i2.id = ${target.id} GROUP BY i2.id
      ) t WHERE i.id = t.id
    `
    console.log('\n(test payments rolled back)')
  }

  console.log('')
  if (failed === 0) {
    console.log('all payment checks passed')
  } else {
    console.log(failed + ' check(s) failed')
  }
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
