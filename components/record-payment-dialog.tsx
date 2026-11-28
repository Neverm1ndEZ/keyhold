'use client'

import { useActionState, useEffect, useState } from 'react'
import { Loader2, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { recordPayment, type RentState } from '@/lib/actions/rent'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function RecordPaymentDialog({
  invoiceId,
  tenant,
  balance,
}: {
  invoiceId: string
  tenant: string
  balance: number
}) {
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState<RentState, FormData>(
    recordPayment,
    null,
  )

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.ok)
      setOpen(false)
    }
  }, [state])

  const today = new Date().toISOString().slice(0, 10)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Wallet className="size-3.5" />
          Record
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form action={action}>
          <DialogHeader>
            <DialogTitle>Record a payment</DialogTitle>
            <DialogDescription>
              {tenant} · {money(balance)} outstanding
            </DialogDescription>
          </DialogHeader>

          <input type="hidden" name="invoiceId" value={invoiceId} />

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="amount">Amount received</Label>
              <Input
                id="amount"
                name="amount"
                type="number"
                min="1"
                max={balance}
                step="1"
                defaultValue={Math.round(balance)}
                required
              />
              <p className="text-xs text-muted-foreground">
                Enter less than the full amount to record a part payment.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="method">Method</Label>
                <Select name="method" defaultValue="upi">
                  <SelectTrigger id="method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upi">UPI</SelectItem>
                    <SelectItem value="neft">NEFT / IMPS</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="cheque">Cheque</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="paidOn">Received on</Label>
                <Input
                  id="paidOn"
                  name="paidOn"
                  type="date"
                  defaultValue={today}
                  max={today}
                  required
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="reference">Reference (optional)</Label>
              <Input id="reference" name="reference" placeholder="UTR or cheque no." />
            </div>

            {state?.error ? (
              <p className="text-sm text-destructive">{state.error}</p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              Record payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
