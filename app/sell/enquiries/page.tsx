import type { Metadata } from 'next'
import Link from 'next/link'
import { BadgeCheck, CalendarCheck, Inbox, Mail, Phone } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import { enquiryThread, myEnquiries } from '@/lib/repos/seller'
import { date, label } from '@/lib/format'
import {
  ConvertToLeaseDialog,
  EnquiryThread,
  MarkRespondedHint,
} from '@/components/enquiry-actions'
import { EmptyState, PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Enquiries' }

export default async function SellerEnquiriesPage() {
  const user = await requireUser()
  const enquiries = await myEnquiries(user.userId)

  const threads = await Promise.all(
    enquiries.map((e) => enquiryThread(e.id, user.userId)),
  )

  const newCount = enquiries.filter((e) => e.status === 'new').length

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Enquiries"
        subtitle={
          enquiries.length
            ? `${enquiries.length} total · ${newCount} awaiting your reply · every sender is identity-verified`
            : undefined
        }
      />

      {enquiries.length === 0 ? (
        <EmptyState
          icon={<Inbox className="mx-auto size-8" />}
          title="No enquiries yet"
          hint="When a verified buyer or renter contacts you about a listing, the conversation shows up here."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link href="/sell/listings">View your listings</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-4">
          {enquiries.map((e, i) => {
            const convertible =
              !!e.unit_id && e.unit_status === 'vacant' && e.status !== 'converted'

            return (
              <li key={e.id} className="rounded-xl border bg-card">
                <header className="flex flex-wrap items-start gap-3 border-b px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{e.buyer_name}</p>
                      {e.buyer_trust !== 'unverified' ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                          <BadgeCheck className="size-3.5" />
                          Verified
                        </span>
                      ) : null}
                      <StatusBadge status={e.status} />
                    </div>
                    <Link
                      href={`/listings/${e.listing_id}`}
                      className="text-sm text-muted-foreground hover:text-foreground"
                    >
                      {e.listing_title} · {e.listing_city}
                    </Link>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {date(e.created_at)}
                  </p>
                </header>

                <div className="space-y-4 px-4 py-3">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <a
                      href={`mailto:${e.buyer_email}`}
                      className="inline-flex items-center gap-1.5 hover:text-foreground"
                    >
                      <Mail className="size-3.5" />
                      {e.buyer_email}
                    </a>
                    {e.buyer_phone ? (
                      <a
                        href={`tel:${e.buyer_phone}`}
                        className="inline-flex items-center gap-1.5 hover:text-foreground"
                      >
                        <Phone className="size-3.5" />
                        {e.buyer_phone}
                      </a>
                    ) : null}
                    {e.viewing_at ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarCheck className="size-3.5" />
                        Viewing {date(e.viewing_at)} ({label(e.viewing_status)})
                      </span>
                    ) : null}
                  </div>

                  <EnquiryThread
                    enquiryId={e.id}
                    messages={threads[i]}
                    label={`Reply to ${e.buyer_name.split(' ')[0]}…`}
                  />

                  <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                    <MarkRespondedHint status={e.status} />
                    {convertible ? (
                      <div className="ml-auto">
                        <ConvertToLeaseDialog
                          enquiryId={e.id}
                          buyerName={e.buyer_name}
                          listingTitle={e.listing_title}
                        />
                      </div>
                    ) : e.unit_id && e.status !== 'converted' ? (
                      <p className="ml-auto text-xs text-muted-foreground">
                        Unit is no longer vacant
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
