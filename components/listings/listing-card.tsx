import Image from 'next/image'
import Link from 'next/link'
import { BadgeCheck, Bath, BedDouble, Maximize } from 'lucide-react'
import type { ListingCard as Listing } from '@/lib/repos/listings'
import { area, label, moneyShort } from '@/lib/format'
import { Badge } from '@/components/ui/badge'

export function ListingCard({ listing }: { listing: Listing }) {
  const image = listing.image_urls[0]

  return (
    <Link
      href={`/listings/${listing.id}`}
      className="group block overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="relative aspect-4/3 overflow-hidden bg-muted">
        {image ? (
          <Image
            src={image}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : null}

        <div className="absolute top-2.5 left-2.5 flex gap-1.5">
          <Badge variant="secondary" className="backdrop-blur-sm">
            {listing.kind === 'sale' ? 'For sale' : 'For rent'}
          </Badge>
          {listing.papers_verified ? (
            <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
              <BadgeCheck className="size-3" />
              Verified
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="space-y-2 p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="tnum text-lg font-semibold">
            {moneyShort(listing.price)}
            {listing.kind === 'rent' ? (
              <span className="text-sm font-normal text-muted-foreground">/mo</span>
            ) : null}
          </p>
          <p className="text-xs text-muted-foreground">
            {label(listing.furnishing)}
          </p>
        </div>

        <div>
          <h3 className="line-clamp-1 text-sm font-medium">{listing.title}</h3>
          <p className="line-clamp-1 text-sm text-muted-foreground">
            {listing.locality}, {listing.city}
          </p>
        </div>

        <div className="flex items-center gap-3 pt-0.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <BedDouble className="size-3.5" />
            {listing.bedrooms}
          </span>
          <span className="inline-flex items-center gap-1">
            <Bath className="size-3.5" />
            {listing.bathrooms}
          </span>
          <span className="inline-flex items-center gap-1">
            <Maximize className="size-3.5" />
            {area(listing.sqft)}
          </span>
        </div>
      </div>
    </Link>
  )
}

export function ListingCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="aspect-4/3 animate-pulse bg-muted" />
      <div className="space-y-2 p-3.5">
        <div className="h-5 w-24 animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
        <div className="h-3 w-32 animate-pulse rounded bg-muted" />
      </div>
    </div>
  )
}
