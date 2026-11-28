import Link from 'next/link'
import { Home } from 'lucide-react'
import { EmptyState } from '@/components/page-header'
import { Button } from '@/components/ui/button'

/**
 * Shown when someone signed in reaches the portal without a tenancy — a
 * landlord or a buyer, usually by typing the URL. An explanation beats a 500.
 */
export function NoTenancy() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <EmptyState
        icon={<Home className="mx-auto size-8" />}
        title="This account has no tenancy"
        hint="The resident portal is for people renting a home through Keyhold. If you have just signed a lease, your manager needs to link it to this email address."
        action={
          <div className="flex justify-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/listings">Browse listings</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/dashboard">Go to my portfolio</Link>
            </Button>
          </div>
        }
      />
    </div>
  )
}
