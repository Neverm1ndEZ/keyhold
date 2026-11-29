'use client'

import { useActionState, useEffect, useState } from 'react'
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Smartphone,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  createRentOrder,
  payRent,
  type OrderState,
  type PayState,
} from '@/lib/actions/portal'
import { money } from '@/lib/format'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Method = 'upi' | 'card' | 'neft'

const METHODS: { value: Method; label: string; hint: string; icon: typeof Smartphone }[] = [
  { value: 'upi', label: 'UPI', hint: 'GPay, PhonePe, Paytm', icon: Smartphone },
  { value: 'card', label: 'Card', hint: 'Credit or debit', icon: CreditCard },
  { value: 'neft', label: 'Bank transfer', hint: 'NEFT / IMPS', icon: Banknote },
]

/**
 * Rent checkout, in the three steps a real Razorpay integration has:
 * create an order, collect the instrument, then verify before crediting.
 *
 * The card screen is deliberately NOT an input. It shows Razorpay's published
 * test card, read-only. A live site that accepts typed card numbers is a
 * phishing surface whatever the label says, and nothing here needs one.
 */
export function PayRentDialog({
  invoiceId,
  balance,
  period,
  trigger,
}: {
  invoiceId: string
  balance: number
  period: string
  trigger?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [method, setMethod] = useState<Method>('upi')
  const [partial, setPartial] = useState(false)
  const [amount, setAmount] = useState(Math.round(balance))
  const [vpa, setVpa] = useState('ananya@okhdfcbank')

  const [orderState, startOrder, creating] = useActionState<OrderState, FormData>(
    createRentOrder,
    null,
  )
  const [payState, pay, paying] = useActionState<PayState, FormData>(payRent, null)

  const order = orderState?.order

  useEffect(() => {
    if (payState?.ok) {
      toast.success(`${payState.ok} · ${payState.paymentId}`)
      setOpen(false)
    }
    if (payState?.error) toast.error(payState.error)
    if (orderState?.error) toast.error(orderState.error)
  }, [payState, orderState])

  // Reset to step one whenever the dialog is reopened.
  useEffect(() => {
    if (!open) {
      setPartial(false)
      setAmount(Math.round(balance))
    }
  }, [open, balance])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button size="sm">Pay rent</Button>}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {order ? 'Complete payment' : `Pay ${period} rent`}
          </DialogTitle>
          <DialogDescription>
            {order ? (
              <span className="font-mono text-xs">{order.orderId}</span>
            ) : (
              `${money(balance)} outstanding`
            )}
          </DialogDescription>
        </DialogHeader>

        {!order ? (
          /* ---------------------------------------- step 1: amount + method */
          <form action={startOrder} className="space-y-4">
            <input type="hidden" name="invoiceId" value={invoiceId} />
            <input type="hidden" name="amount" value={amount} />

            <div className="space-y-2">
              <Label>How would you like to pay?</Label>
              {METHODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setMethod(m.value)}
                  aria-pressed={method === m.value}
                  className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    method === m.value ? 'border-primary bg-primary/5' : 'hover:bg-accent'
                  }`}
                >
                  <m.icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1">
                    <span className="block text-sm font-medium">{m.label}</span>
                    <span className="block text-xs text-muted-foreground">{m.hint}</span>
                  </span>
                  {method === m.value ? <CheckCircle2 className="size-4 text-primary" /> : null}
                </button>
              ))}
            </div>

            {partial ? (
              <div className="space-y-2">
                <Label htmlFor="partial-amount">Amount to pay</Label>
                <Input
                  id="partial-amount"
                  type="number"
                  min={1}
                  max={Math.round(balance)}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                />
                <button
                  type="button"
                  onClick={() => {
                    setPartial(false)
                    setAmount(Math.round(balance))
                  }}
                  className="text-xs text-muted-foreground underline underline-offset-2"
                >
                  Pay the full amount instead
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPartial(true)
                  setAmount(Math.round(balance / 2))
                }}
                className="text-xs text-muted-foreground underline underline-offset-2"
              >
                Pay part of it instead
              </button>
            )}

            <Button type="submit" className="w-full" disabled={creating}>
              {creating ? <Loader2 className="size-4 animate-spin" /> : null}
              Continue · {money(amount)}
            </Button>
          </form>
        ) : (
          /* ------------------------------------- step 2: the instrument */
          <form action={pay} className="space-y-4">
            <input type="hidden" name="invoiceId" value={invoiceId} />
            <input type="hidden" name="orderId" value={order.orderId} />
            <input type="hidden" name="method" value={method} />
            <input type="hidden" name="amount" value={order.amount} />

            {method === 'upi' ? (
              <div className="space-y-2">
                <Label htmlFor="vpa">UPI ID</Label>
                <Input
                  id="vpa"
                  value={vpa}
                  onChange={(e) => setVpa(e.target.value)}
                  placeholder="name@bank"
                />
                <p className="text-xs text-muted-foreground">
                  A collect request would arrive in your UPI app. Nothing is sent
                  in this demo.
                </p>
              </div>
            ) : method === 'card' ? (
              <div className="space-y-2">
                <Label>Card</Label>
                <div className="rounded-lg border bg-muted/40 p-4">
                  <p className="font-mono text-lg tracking-widest">
                    4111 1111 1111 1111
                  </p>
                  <div className="mt-2 flex gap-6 font-mono text-xs text-muted-foreground">
                    <span>12 / 30</span>
                    <span>CVV •••</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Razorpay&apos;s published test card, shown read-only. This
                  build never accepts a typed card number.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Transfer to</Label>
                <dl className="space-y-1.5 rounded-lg border bg-muted/40 p-4 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Account</dt>
                    <dd className="font-mono">2847 1100 4412</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">IFSC</dt>
                    <dd className="font-mono">HDFC0001234</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Name</dt>
                    <dd>Sharma Properties</dd>
                  </div>
                </dl>
                <p className="text-xs text-muted-foreground">
                  Confirm once the transfer leaves your bank. Your manager
                  reconciles it against this month.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <span className="text-sm text-muted-foreground">Amount</span>
              <span className="tnum text-sm font-semibold">{money(order.amount)}</span>
            </div>

            <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
              <strong className="font-medium text-foreground">Demo.</strong> This
              mirrors Razorpay&apos;s order → checkout → verify flow. No money
              moves and no card details are collected, but your ledger and your
              manager&apos;s books update exactly as they would for a real
              payment.
            </p>

            <Button type="submit" className="w-full" disabled={paying}>
              {paying ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {method === 'upi' ? 'Waiting for approval…' : 'Contacting bank…'}
                </>
              ) : (
                <>
                  <Lock className="size-3.5" />
                  {method === 'neft' ? 'I have transferred' : `Pay ${money(order.amount)}`}
                </>
              )}
            </Button>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mx-auto flex items-center gap-1 text-xs text-muted-foreground underline underline-offset-2"
            >
              <ArrowLeft className="size-3" />
              Cancel this payment
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
