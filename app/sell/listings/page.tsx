import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { BadgeCheck, Building2, Eye, Home, MessageSquare } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import { myListings } from '@/lib/repos/seller'
import { moneyShort, number } from '@/lib/format'
import { EmptyState, PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Your listings' }

export default async function SellerListingsPage() {
  const user = await requireUser()
  const listings = await myListings(user.userId)

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Your listings"
        subtitle={
          listings.length
            ? `${listings.length} listing${listings.length === 1 ? '' : 's'}`
            : undefined
        }
      />

      {listings.length === 0 ? (
        <EmptyState
          icon={<Home className="mx-auto size-8" />}
          title="Nothing listed yet"
          hint="Landlords can publish a vacant unit straight from their portfolio. Individual sellers list a property once their papers are verified."
          action={
            <div className="flex justify-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/properties">Publish a vacancy</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/me/verification">Verify to list</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <ul className="space-y-3">
          {listings.map((l) => (
            <li
              key={l.id}
              className="flex gap-4 rounded-xl border bg-card p-3"
            >
              <div className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-muted">
                {l.image_urls[0] ? (
                  <Image
                    src={l.image_urls[0]}
                    alt=""
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                ) : null}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/listings/${l.id}`}
                    className="font-medium hover:underline"
                  >
                    {l.title}
                  </Link>
                  <StatusBadge status={l.status} />
                  {l.papers_verified ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                      <BadgeCheck className="size-3.5" />
                      Papers verified
                    </span>
                  ) : null}
                  {l.from_portfolio ? (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Building2 className="size-3.5" />
                      From portfolio
                    </span>
                  ) : null}
                </div>

                <p className="mt-0.5 text-sm text-muted-foreground">
                  {l.locality}, {l.city} ·{' '}
                  <span className="tnum font-medium text-foreground">
                    {moneyShort(l.price)}
                    {l.kind === 'rent' ? '/mo' : ''}
                  </span>
                </p>

                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Eye className="size-3.5" />
                    {number(l.view_count)} views
                  </span>
                  <Link
                    href="/sell/enquiries"
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    <MessageSquare className="size-3.5" />
                    {l.enquiries} enquir{l.enquiries === 1 ? 'y' : 'ies'}
                    {l.new_enquiries > 0 ? (
                      <span className="ml-1 rounded-full bg-primary px-1.5 text-[10px] font-medium text-primary-foreground">
                        {l.new_enquiries} new
                      </span>
                    ) : null}
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
