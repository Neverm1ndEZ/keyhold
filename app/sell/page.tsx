import type { Metadata } from 'next'
import Link from 'next/link'
import { Eye, Inbox, Plus, ShieldCheck } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import { myEnquiries, myListings } from '@/lib/repos/seller'
import { myTrust } from '@/lib/repos/verifications'
import { number } from '@/lib/format'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Sell or rent out' }

export default async function SellHome() {
  const user = await requireUser()
  const [listings, enquiries, trust] = await Promise.all([
    myListings(user.userId),
    myEnquiries(user.userId),
    myTrust(user.userId),
  ])

  const published = listings.filter((l) => l.status === 'published').length
  const views = listings.reduce((a, l) => a + l.view_count, 0)
  const newEnquiries = enquiries.filter((e) => e.status === 'new').length

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Sell or rent out"
        subtitle="List a property and hear only from people who have verified who they are."
        actions={
          <Button size="sm" asChild>
            <Link href="/sell/listings">
              <Plus className="size-3.5" />
              New listing
            </Link>
          </Button>
        }
      />

      {trust !== 'seller_verified' ? (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <ShieldCheck className="size-5 shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Verify before you publish</p>
            <p className="text-sm text-muted-foreground">
              Submit an identity document and your property papers. Buyers see
              the badge, which is why they reply.
            </p>
          </div>
          <Button size="sm" asChild>
            <Link href="/me/verification">Verify now</Link>
          </Button>
        </div>
      ) : null}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Tile label="Published listings" value={number(published)} />
        <Tile label="Total views" value={number(views)} icon={<Eye className="size-3.5" />} />
        <Tile
          label="New enquiries"
          value={number(newEnquiries)}
          icon={<Inbox className="size-3.5" />}
          href="/sell/enquiries"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/sell/listings"
          className="rounded-xl border bg-card p-5 transition-colors hover:bg-accent/50"
        >
          <h2 className="font-medium">Your listings</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {listings.length
              ? `${listings.length} listing${listings.length === 1 ? '' : 's'}, ${published} live`
              : 'Nothing listed yet'}
          </p>
        </Link>
        <Link
          href="/sell/enquiries"
          className="rounded-xl border bg-card p-5 transition-colors hover:bg-accent/50"
        >
          <h2 className="font-medium">Enquiries</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {enquiries.length
              ? `${enquiries.length} total, ${newEnquiries} awaiting a reply`
              : 'No enquiries yet'}
          </p>
        </Link>
      </div>
    </div>
  )
}

function Tile({
  label,
  value,
  icon,
  href,
}: {
  label: string
  value: string
  icon?: React.ReactNode
  href?: string
}) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="tnum mt-1 text-2xl font-semibold">{value}</p>
    </>
  )
  return href ? (
    <Link href={href} className="rounded-xl border bg-card p-4 transition-colors hover:bg-accent/50">
      {body}
    </Link>
  ) : (
    <div className="rounded-xl border bg-card p-4">{body}</div>
  )
}
