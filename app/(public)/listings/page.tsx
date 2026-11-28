import type { Metadata } from 'next'
import Link from 'next/link'
import { SearchX } from 'lucide-react'
import {
  listingFacets,
  searchListings,
  type ListingFilters,
} from '@/lib/repos/listings'
import { number } from '@/lib/format'
import { FilterBar } from '@/components/listings/filter-bar'
import { ListingCard } from '@/components/listings/listing-card'
import { Button } from '@/components/ui/button'
import type { Furnishing, ListingKind } from '@/lib/types'

export const metadata: Metadata = {
  title: 'Properties to rent and buy',
  description:
    'Verified listings across Bengaluru, Mumbai, Pune and Gurugram. Contact owners directly once you verify your identity.',
}

const int = (v: string | undefined) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

export default async function ListingsPage(props: PageProps<'/listings'>) {
  const sp = await props.searchParams
  const one = (k: string) => {
    const v = sp[k]
    return Array.isArray(v) ? v[0] : v
  }

  const filters: ListingFilters = {
    q: one('q'),
    city: one('city'),
    locality: one('locality'),
    kind: one('kind') as ListingKind | undefined,
    furnishing: one('furnishing') as Furnishing | undefined,
    bhk: int(one('bhk')),
    minPrice: int(one('minPrice')),
    maxPrice: int(one('maxPrice')),
    sort: one('sort'),
    page: int(one('page')) ?? 1,
  }

  const [results, facets] = await Promise.all([
    searchListings(filters),
    listingFacets(),
  ])

  const pageHref = (p: number) => {
    const next = new URLSearchParams(
      Object.entries(sp).flatMap(([k, v]) =>
        v === undefined ? [] : [[k, Array.isArray(v) ? v[0] : v] as [string, string]],
      ),
    )
    next.set('page', String(p))
    return `/listings?${next}`
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {filters.kind === 'sale'
            ? 'Properties for sale'
            : filters.kind === 'rent'
              ? 'Properties for rent'
              : 'Find your next place'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {number(results.total)} {results.total === 1 ? 'property' : 'properties'}
          {filters.city ? ` in ${filters.city}` : ' across four cities'} · owners
          are identity-verified before they can publish
        </p>
      </div>

      <div className="mb-6">
        <FilterBar cities={facets.cities} localities={facets.localities} />
      </div>

      {results.items.length === 0 ? (
        <div className="rounded-xl border border-dashed py-20 text-center">
          <SearchX className="mx-auto size-8 text-muted-foreground" />
          <h2 className="mt-3 font-medium">No properties match those filters</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Try widening the price range, clearing the locality, or searching a
            different city.
          </p>
          <Button variant="outline" size="sm" className="mt-4" asChild>
            <Link href="/listings">Clear all filters</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.items.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>

          {results.totalPages > 1 ? (
            <div className="mt-8 flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={results.page <= 1}
                asChild={results.page > 1}
              >
                {results.page > 1 ? (
                  <Link href={pageHref(results.page - 1)}>Previous</Link>
                ) : (
                  <span>Previous</span>
                )}
              </Button>
              <span className="px-2 text-sm text-muted-foreground">
                Page {results.page} of {results.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={results.page >= results.totalPages}
                asChild={results.page < results.totalPages}
              >
                {results.page < results.totalPages ? (
                  <Link href={pageHref(results.page + 1)}>Next</Link>
                ) : (
                  <span>Next</span>
                )}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
