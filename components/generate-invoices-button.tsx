'use client'

import { useTransition } from 'react'
import { CalendarPlus, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { generateInvoices } from '@/lib/actions/rent'
import { Button } from '@/components/ui/button'

/**
 * Generating this month's rent is idempotent at the database level
 * (UNIQUE on lease_id + period_month), so pressing this twice is safe —
 * which someone always does.
 */
export function GenerateInvoicesButton() {
  const [pending, start] = useTransition()

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await generateInvoices()
          if (result?.error) toast.error(result.error)
          else if (result?.ok) toast.success(result.ok)
        })
      }
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <CalendarPlus className="size-3.5" />
      )}
      Generate this month
    </Button>
  )
}
