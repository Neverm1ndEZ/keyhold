import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  BadgeCheck,
  Bath,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  Eye,
  MapPin,
  Maximize,
  Sofa,
} from 'lucide-react'
import { optionalUser } from '@/lib/auth'
import { sql } from '@/lib/db'
import { area, date, label, money, moneyShort, number } from '@/lib/format'
import { getListing, similarListings } from '@/lib/repos/listings'
import { EnquiryPanel } from '@/components/listings/enquiry-panel'
import { ListingCard } from '@/components/listings/listing-card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'

export async function generateMetadata(
  props: PageProps<'/listings/[id]'>,
): Promise<Metadata> {
  const { id } = await props.params
  const listing = await getListing(id)
  if (!listing) return { title: 'Listing not found' }
  return {
    title: listing.title,
    description: listing.description.slice(0, 160),
  }
}

export default async function ListingPage(props: PageProps<'/listings/[id]'>) {
  const { id } = await props.params
  const listing = await getListing(id)
  if (!listing || listing.status === 'draft') notFound()

  const user = await optionalUser()

  // Trust is read fresh rather than taken from the session claim, so a user who
  // verified a moment ago sees the contact details without signing in again.
  let verified = false
  let alreadyEnquired = false
  if (user) {
    const [row] = (await sql`
      SELECT
        (SELECT trust_level FROM users WHERE id = ${user.userId}) AS trust,
        EXISTS (
          SELECT 1 FROM enquiries
          WHERE listing_id = ${id} AND buyer_user_id = ${user.userId}
        ) AS enquired
    `) as { trust: string; enquired: boolean }[]
    verified = row.trust === 'id_verified' || row.trust === 'seller_verified'
    alreadyEnquired = row.enquired
  }

  const similar = await similarListings(listing)
  const images = listing.image_urls.length ? listing.image_urls : []

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <nav className="mb-4 text-sm text-muted-foreground">
        <Link href="/listings" className="hover:text-foreground">
          Listings
        </Link>
        <span className="mx-1.5">/</span>
        <Link
          href={`/listings?city=${encodeURIComponent(listing.city)}`}
          className="hover:text-foreground"
        >
          {listing.city}
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-foreground">{listing.locality}</span>
      </nav>

      {/* gallery */}
      <div className="grid gap-2 overflow-hidden rounded-xl sm:grid-cols-4 sm:grid-rows-2">
        {images.slice(0, 5).map((src, i) => (
          <div
            key={src + i}
            className={`relative bg-muted ${
              i === 0
                ? 'aspect-4/3 sm:col-span-2 sm:row-span-2 sm:aspect-auto'
                : 'hidden aspect-4/3 sm:block'
            }`}
          >
            <Image
              src={src}
              alt=""
              fill
              priority={i === 0}
              sizes={i === 0 ? '(max-width: 640px) 100vw, 50vw' : '25vw'}
              className="object-cover"
            />
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              {listing.kind === 'sale' ? 'For sale' : 'For rent'}
            </Badge>
            {listing.papers_verified ? (
              <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                <BadgeCheck className="size-3" />
                Papers verified
              </Badge>
            ) : null}
            {listing.from_portfolio ? (
              <Badge variant="outline" className="gap-1">
                <Building2 className="size-3" />
                Professionally managed
              </Badge>
            ) : null}
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight">
            {listing.title}
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
            <MapPin className="size-4" />
            {listing.address}, {listing.locality}, {listing.city} {listing.pincode}
          </p>

          <div className="mt-4 flex items-baseline gap-3">
            <p className="tnum text-3xl font-semibold">
              {moneyShort(listing.price)}
              {listing.kind === 'rent' ? (
                <span className="text-base font-normal text-muted-foreground">
                  /month
                </span>
              ) : null}
            </p>
            {listing.deposit ? (
              <p className="text-sm text-muted-foreground">
                {money(listing.deposit)} deposit
              </p>
            ) : null}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact icon={<BedDouble className="size-4" />} label="Bedrooms" value={`${listing.bedrooms} BHK`} />
            <Fact icon={<Bath className="size-4" />} label="Bathrooms" value={String(listing.bathrooms)} />
            <Fact icon={<Maximize className="size-4" />} label="Area" value={area(listing.sqft)} />
            <Fact icon={<Sofa className="size-4" />} label="Furnishing" value={label(listing.furnishing)} />
          </div>

          <Separator className="my-6" />

          <h2 className="font-medium">About this property</h2>
          <p className="mt-2 leading-relaxed whitespace-pre-line text-muted-foreground">
            {listing.description}
          </p>

          {listing.amenities.length ? (
            <>
              <h2 className="mt-6 font-medium">Amenities</h2>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {listing.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Check className="size-3.5 text-emerald-600" />
                    {a}
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {listing.available_from ? (
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5" />
                Available from {date(listing.available_from)}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <Eye className="size-3.5" />
              {number(listing.view_count)} views
            </span>
            <span>Listed {date(listing.published_at)}</span>
          </div>
        </div>

        {/* contact */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="mb-3 rounded-xl border bg-card p-5">
            <p className="text-xs text-muted-foreground">Listed by</p>
            <p className="mt-0.5 font-medium">
              {listing.org_name ?? listing.owner_name}
            </p>
            {listing.owner_trust === 'seller_verified' ? (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-emerald-600">
                <BadgeCheck className="size-3.5" />
                Identity &amp; papers verified
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-muted-foreground">
                Identity verified
              </p>
            )}
          </div>

          <EnquiryPanel
            listingId={listing.id}
            ownerName={listing.owner_name}
            ownerEmail={verified ? listing.owner_email : ''}
            ownerPhone={verified ? listing.owner_phone : null}
            signedIn={!!user}
            verified={verified}
            isOwn={user?.userId === listing.owner_user_id}
            alreadyEnquired={alreadyEnquired}
          />
        </aside>
      </div>

      {similar.length ? (
        <section className="mt-12">
          <h2 className="mb-4 text-lg font-medium">Similar properties</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function Fact({
  icon,
  label: text,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="rounded-lg border p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {text}
      </p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  )
}
