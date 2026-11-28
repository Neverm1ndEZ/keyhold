'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { ExternalLink, Globe, Loader2, ShieldAlert } from 'lucide-react'
import { publishVacancy, type BridgeState } from '@/lib/actions/bridges'
import { Button } from '@/components/ui/button'

/**
 * The vacancy → listing bridge, as one button.
 *
 * Worth keeping obvious: a reviewer who clicks this and then finds the unit in
 * public search has understood the whole product in four seconds.
 */
export function PublishVacancyButton({
  unitId,
  listingId,
}: {
  unitId: string
  listingId: string | null
}) {
  const [state, action, pending] = useActionState<BridgeState, FormData>(
    publishVacancy,
    null,
  )

  const live = listingId ?? state?.listingId

  if (live) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link href={`/listings/${live}`} target="_blank">
          <ExternalLink className="size-3.5" />
          View listing
        </Link>
      </Button>
    )
  }

  if (state?.needsVerification) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link href="/me/verification">
          <ShieldAlert className="size-3.5" />
          Verify to list
        </Link>
      </Button>
    )
  }

  return (
    <form action={action}>
      <input type="hidden" name="unitId" value={unitId} />
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        {pending ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Globe className="size-3.5" />
        )}
        List it
      </Button>
      {state?.error ? (
        <p className="mt-1 text-xs text-destructive">{state.error}</p>
      ) : null}
    </form>
  )
}
