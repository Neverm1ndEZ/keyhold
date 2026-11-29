'use client'

import { useActionState, useEffect, useState } from 'react'
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  Smartphone,
} from 'lucide-react'
import { toast } from 'sonner'
import { payRent, type PayState } from '@/lib/actions/portal'
import { money } from '@/lib/format'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const METHODS = [
  { value: 'upi', label: 'UPI', hint: 'GPay, PhonePe, Paytm', icon: Smartphone },
  { value: 'card', label: 'Card', hint: 'Credit or debit', icon: CreditCard },
  { value: 'neft', label: 'Bank transfer', hint: 'NEFT / IMPS', icon: Banknote },
]

/**
 * Rent checkout.
 *
 * Deliberately labelled a demo in the dialog itself rather than only in the
 * README — someone clicking "Pay" should know before they click that no money
 * moves, not after.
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
  const [method, setMethod] = useState('upi')
  const [partial, setPartial] = useState(false)
  const [state, action, pending] = useActionState<PayState, FormData>(
    payRent,
    null,
  )

  useEffect(() => {
    if (state?.ok) {
      toast.success(`${state.ok} · ${state.paymentId}`)
      setOpen(false)
    }
    if (state?.error) toast.error(state.error)
  }, [state])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button size="sm">Pay rent</Button>}
      </DialogTrigger>
      <DialogContent>
        <form action={action}>
          <DialogHeader>
            <DialogTitle>Pay {period} rent</DialogTitle>
            <DialogDescription>
              {money(balance)} outstanding
            </DialogDescription>
          </DialogHeader>

          <input type="hidden" name="invoiceId" value={invoiceId} />
          <input type="hidden" name="method" value={method} />

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>How would you like to pay?</Label>
              <div className="grid gap-2">
                {METHODS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setMethod(m.value)}
                    aria-pressed={method === m.value}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      method === m.value
                        ? 'border-primary bg-primary/5'
                        : 'hover:bg-accent'
                    }`}
                  >
                    <m.icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1">
                      <span className="block text-sm font-medium">{m.label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {m.hint}
                      </span>
                    </span>
                    {method === m.value ? (
                      <CheckCircle2 className="size-4 text-primary" />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>

            {partial ? (
              <div className="grid gap-2">
                <Label htmlFor="amount">Amount to pay</Label>
                <Input
                  id="amount"
                  name="amount"
                  type="number"
                  min="1"
                  max={Math.round(balance)}
                  defaultValue={Math.round(balance / 2)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setPartial(false)}
                  className="w-fit text-xs text-muted-foreground underline underline-offset-2"
                >
                  Pay the full amount instead
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPartial(true)}
                className="w-fit text-xs text-muted-foreground underline underline-offset-2"
              >
                Pay part of it instead
              </button>
            )}

            <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
              <strong className="font-medium text-foreground">Demo.</strong> This
              mirrors a Razorpay order → checkout → verify flow, but no money
              moves and no card details are collected. Your ledger and your
              manager&apos;s books update as they would for a real payment.
            </p>
          </div>

          <DialogFooter>
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Contacting bank…
                </>
              ) : (
                `Pay ${money(partial ? balance / 2 : balance)}`
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
