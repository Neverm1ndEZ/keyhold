import type { Metadata } from 'next'
import Link from 'next/link'
import { Heart, Search } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import { mySavedListings } from '@/lib/repos/seller'
import { EmptyState, PageHeader } from '@/components/page-header'
import { ListingCard } from '@/components/listings/listing-card'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Saved' }

export default async function SavedPage() {
  const user = await requireUser()
  const listings = await mySavedListings(user.userId)

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Saved properties"
        subtitle={listings.length ? `${listings.length} shortlisted` : undefined}
      />

      {listings.length === 0 ? (
        <EmptyState
          icon={<Heart className="mx-auto size-8" />}
          title="Nothing saved yet"
          hint="Tap the heart on any listing to shortlist it and compare later."
          action={
            <Button size="sm" asChild>
              <Link href="/listings">
                <Search className="size-3.5" />
                Browse listings
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      )}
    </div>
  )
}
