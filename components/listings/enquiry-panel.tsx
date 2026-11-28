'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { CheckCircle2, Loader2, Lock, Mail, Phone, ShieldCheck } from 'lucide-react'
import { createEnquiry, type EnquiryState } from '@/lib/actions/enquiries'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

type Props = {
  listingId: string
  ownerName: string
  ownerEmail: string
  ownerPhone: string | null
  signedIn: boolean
  verified: boolean
  isOwn: boolean
  alreadyEnquired: boolean
}

/**
 * The contact panel, in four states: signed out, signed in but unverified,
 * verified, and "this is your own listing".
 *
 * Owner contact details are not rendered at all unless the viewer is verified —
 * they are omitted server-side, not hidden with CSS, so they never reach the
 * page source.
 */
export function EnquiryPanel({
  listingId,
  ownerName,
  ownerEmail,
  ownerPhone,
  signedIn,
  verified,
  isOwn,
  alreadyEnquired,
}: Props) {
  const [state, formAction, pending] = useActionState<EnquiryState, FormData>(
    createEnquiry,
    null,
  )

  if (isOwn) {
    return (
      <div className="rounded-xl border bg-card p-5">
        <p className="text-sm font-medium">This is your listing</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Enquiries from verified buyers appear in your seller inbox.
        </p>
        <Button variant="outline" size="sm" className="mt-3" asChild>
          <Link href="/sell/enquiries">View enquiries</Link>
        </Button>
      </div>
    )
  }

  if (!signedIn || !verified) {
    return (
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
            <Lock className="size-4 text-muted-foreground" />
          </span>
          <div>
            <p className="text-sm font-medium">Contact details are protected</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {signedIn
                ? `Verify your identity with Aadhaar, PAN or a driving licence to see ${ownerName.split(' ')[0]}'s number and send an enquiry.`
                : 'Sign in and verify your identity to contact the owner directly.'}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
            <Phone className="size-3.5" />
            <span className="blur-[5px] select-none">+91 98XXX XXXXX</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
            <Mail className="size-3.5" />
            <span className="blur-[5px] select-none">owner@example.in</span>
          </div>
        </div>

        <Button className="mt-4 w-full" asChild>
          <Link href={signedIn ? '/me/verification' : `/login?next=/listings/${listingId}`}>
            <ShieldCheck className="size-4" />
            {signedIn ? 'Verify my identity' : 'Sign in to continue'}
          </Link>
        </Button>
        <p className="mt-2.5 text-center text-xs text-muted-foreground">
          Verification keeps both sides honest — owners only hear from real,
          serious people.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-4 text-emerald-600" />
        <p className="text-sm font-medium">You&apos;re verified</p>
      </div>

      <div className="mt-3 space-y-2 text-sm">
        <a
          href={`tel:${ownerPhone ?? ''}`}
          className="flex items-center gap-2 rounded-lg border px-3 py-2 transition-colors hover:bg-accent"
        >
          <Phone className="size-3.5 text-muted-foreground" />
          {ownerPhone ?? 'Not provided'}
        </a>
        <a
          href={`mailto:${ownerEmail}`}
          className="flex items-center gap-2 rounded-lg border px-3 py-2 transition-colors hover:bg-accent"
        >
          <Mail className="size-3.5 text-muted-foreground" />
          <span className="truncate">{ownerEmail}</span>
        </a>
      </div>

      {state?.ok || alreadyEnquired ? (
        <Alert className="mt-4">
          <CheckCircle2 className="size-4" />
          <AlertDescription>
            Enquiry sent. Track the conversation in{' '}
            <Link href="/me/enquiries" className="font-medium underline underline-offset-4">
              your enquiries
            </Link>
            .
          </AlertDescription>
        </Alert>
      ) : (
        <form action={formAction} className="mt-4 space-y-2">
          <input type="hidden" name="listingId" value={listingId} />
          <Textarea
            name="message"
            rows={3}
            required
            minLength={10}
            placeholder={`Hi ${ownerName.split(' ')[0]}, is this still available? I'd like to arrange a viewing.`}
            aria-label="Your message"
          />
          {state?.error ? (
            <p className="text-sm text-destructive">{state.error}</p>
          ) : null}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Send enquiry
          </Button>
        </form>
      )}
    </div>
  )
}
