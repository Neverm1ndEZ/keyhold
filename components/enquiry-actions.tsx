'use client'

import Link from 'next/link'
import { useActionState, useEffect, useRef, useState } from 'react'
import { CheckCircle2, FileSignature, Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { convertEnquiryToLease, type BridgeState } from '@/lib/actions/bridges'
import { replyToEnquiry, type EnquiryState } from '@/lib/actions/enquiries'
import type { ThreadMessage } from '@/lib/repos/seller'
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
import { Textarea } from '@/components/ui/textarea'

/**
 * The enquiry → lease bridge, as a dialog.
 *
 * Only offered when the listing came from the portfolio and the unit is still
 * vacant; an individual seller's flat has no unit to lease against.
 */
export function ConvertToLeaseDialog({
  enquiryId,
  buyerName,
  listingTitle,
}: {
  enquiryId: string
  buyerName: string
  listingTitle: string
}) {
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState<BridgeState, FormData>(
    convertEnquiryToLease,
    null,
  )

  useEffect(() => {
    if (state?.leaseId) {
      toast.success('Lease created. The unit is now occupied.')
      setOpen(false)
    }
    if (state?.error) toast.error(state.error)
  }, [state])

  const today = new Date().toISOString().slice(0, 10)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <FileSignature className="size-3.5" />
          Convert to lease
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form action={action}>
          <DialogHeader>
            <DialogTitle>Create a lease</DialogTitle>
            <DialogDescription>
              {buyerName} · {listingTitle}
            </DialogDescription>
          </DialogHeader>

          <input type="hidden" name="enquiryId" value={enquiryId} />

          <div className="grid gap-4 py-4">
            <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
              This creates the tenant and the lease, raises the first rent
              invoice, marks the unit occupied and closes the listing.
            </p>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 grid gap-2">
                <Label htmlFor="startDate">Start date</Label>
                <Input
                  id="startDate"
                  name="startDate"
                  type="date"
                  defaultValue={today}
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="months">Months</Label>
                <Input
                  id="months"
                  name="months"
                  type="number"
                  min="1"
                  max="60"
                  defaultValue="11"
                  required
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="rentDueDay">Rent due on day</Label>
              <Input
                id="rentDueDay"
                name="rentDueDay"
                type="number"
                min="1"
                max="28"
                defaultValue="5"
                required
              />
            </div>

            {state?.error ? (
              <p className="text-sm text-destructive">{state.error}</p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              Create lease
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function EnquiryThread({
  enquiryId,
  messages,
  label,
}: {
  enquiryId: string
  messages: ThreadMessage[]
  label: string
}) {
  const [state, action, pending] = useActionState<EnquiryState, FormData>(
    replyToEnquiry,
    null,
  )
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
    if (state?.error) toast.error(state.error)
  }, [state])

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {messages.map((m) => (
          <li
            key={m.id}
            className={`max-w-[85%] rounded-lg border px-3 py-2 text-sm ${
              m.is_owner ? 'ml-auto bg-primary/5' : 'bg-card'
            }`}
          >
            <p className="text-xs text-muted-foreground">
              {m.author} ·{' '}
              {new Date(m.created_at).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
              })}
            </p>
            <p className="mt-0.5 whitespace-pre-line">{m.body}</p>
          </li>
        ))}
      </ul>

      <form ref={formRef} action={action} className="flex gap-2">
        <input type="hidden" name="enquiryId" value={enquiryId} />
        <Textarea
          name="body"
          rows={1}
          required
          placeholder={label}
          className="min-h-9 flex-1 resize-none py-2"
          aria-label="Reply"
        />
        <Button type="submit" size="icon" disabled={pending} aria-label="Send reply">
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
        </Button>
      </form>
    </div>
  )
}

export function MarkRespondedHint({ status }: { status: string }) {
  if (status !== 'converted') return null
  return (
    <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
      <CheckCircle2 className="size-3.5" />
      Converted to a lease —{' '}
      <Link href="/leases" className="underline underline-offset-2">
        view
      </Link>
    </span>
  )
}
