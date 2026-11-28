import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { CalendarCheck, MessageSquare, Search } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import { enquiryThread, myBuyerEnquiries } from '@/lib/repos/seller'
import { date, label, moneyShort } from '@/lib/format'
import { EnquiryThread } from '@/components/enquiry-actions'
import { EmptyState, PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'My enquiries' }

export default async function MyEnquiriesPage() {
  const user = await requireUser()
  const enquiries = await myBuyerEnquiries(user.userId)
  const threads = await Promise.all(
    enquiries.map((e) => enquiryThread(e.id, user.userId)),
  )

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        title="My enquiries"
        subtitle={
          enquiries.length
            ? `${enquiries.length} conversation${enquiries.length === 1 ? '' : 's'} with owners`
            : undefined
        }
      />

      {enquiries.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="mx-auto size-8" />}
          title="No enquiries yet"
          hint="Find a place you like and message the owner. Once you are verified, their contact details unlock too."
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
        <ul className="space-y-4">
          {enquiries.map((e, i) => (
            <li key={e.id} className="rounded-xl border bg-card">
              <header className="flex gap-3 border-b p-3">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {e.image_urls[0] ? (
                    <Image src={e.image_urls[0]} alt="" fill sizes="64px" className="object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/listings/${e.listing_id}`} className="font-medium hover:underline">
                      {e.listing_title}
                    </Link>
                    <StatusBadge status={e.status} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {e.locality}, {e.listing_city} ·{' '}
                    <span className="tnum font-medium text-foreground">
                      {moneyShort(e.price)}{e.listing_kind === 'rent' ? '/mo' : ''}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Listed by {e.owner_name} · sent {date(e.created_at)}
                  </p>
                </div>
              </header>

              <div className="space-y-3 p-3">
                {e.viewing_at ? (
                  <p className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-600/5 px-3 py-1.5 text-sm">
                    <CalendarCheck className="size-3.5 text-emerald-600" />
                    Viewing {date(e.viewing_at)} · {label(e.viewing_status)}
                  </p>
                ) : null}

                {e.listing_status === 'closed' && e.status !== 'converted' ? (
                  <p className="text-sm text-muted-foreground">
                    This property is no longer available.
                  </p>
                ) : null}

                <EnquiryThread
                  enquiryId={e.id}
                  messages={threads[i]}
                  label={`Message ${e.owner_name.split(' ')[0]}…`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
