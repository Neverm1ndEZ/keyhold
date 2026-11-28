'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useState, useTransition } from 'react'
import { Loader2, Search, X } from 'lucide-react'
import { SORT_OPTIONS } from '@/lib/repos/listings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const ANY = '__any'

/**
 * Filters live in the URL, not in component state.
 *
 * That makes a filtered search shareable, makes the back button behave, and
 * means the server re-renders the results — so there is no client-side cache to
 * keep in sync with the query.
 */
export function FilterBar({
  cities,
  localities,
}: {
  cities: { city: string; n: number }[]
  localities: { city: string; locality: string }[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [q, setQ] = useState(params.get('q') ?? '')

  const city = params.get('city') ?? ''

  const update = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params)
      for (const [k, v] of Object.entries(changes)) {
        if (v === null || v === '' || v === ANY) next.delete(k)
        else next.set(k, v)
      }
      next.delete('page') // a new filter always returns to page one
      startTransition(() => router.push(`${pathname}?${next}`, { scroll: false }))
    },
    [params, pathname, router],
  )

  const active = ['city', 'locality', 'kind', 'bhk', 'furnishing', 'minPrice', 'maxPrice', 'q']
    .filter((k) => params.get(k))

  const localityOptions = localities
    .filter((l) => !city || l.city === city)
    .map((l) => l.locality)

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            update({ q })
          }}
        >
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by locality, city or keyword…"
            className="pl-9"
            aria-label="Search listings"
          />
        </form>

        <Select
          value={params.get('sort') ?? 'newest'}
          onValueChange={(v) => update({ sort: v })}
        >
          <SelectTrigger className="sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={params.get('kind') ?? ANY}
          onValueChange={(v) => update({ kind: v })}
        >
          <SelectTrigger size="sm" className="w-[120px]">
            <SelectValue placeholder="Any" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Rent or buy</SelectItem>
            <SelectItem value="rent">For rent</SelectItem>
            <SelectItem value="sale">For sale</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={city || ANY}
          onValueChange={(v) => update({ city: v, locality: null })}
        >
          <SelectTrigger size="sm" className="w-[150px]">
            <SelectValue placeholder="Any city" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>All cities</SelectItem>
            {cities.map((c) => (
              <SelectItem key={c.city} value={c.city}>
                {c.city} ({c.n})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={params.get('locality') ?? ANY}
          onValueChange={(v) => update({ locality: v })}
        >
          <SelectTrigger size="sm" className="w-[160px]">
            <SelectValue placeholder="Any locality" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>All localities</SelectItem>
            {localityOptions.map((l) => (
              <SelectItem key={l} value={l}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={params.get('bhk') ?? ANY}
          onValueChange={(v) => update({ bhk: v })}
        >
          <SelectTrigger size="sm" className="w-[110px]">
            <SelectValue placeholder="Any BHK" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any size</SelectItem>
            <SelectItem value="1">1 BHK</SelectItem>
            <SelectItem value="2">2 BHK</SelectItem>
            <SelectItem value="3">3 BHK</SelectItem>
            <SelectItem value="4">4+ BHK</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={params.get('furnishing') ?? ANY}
          onValueChange={(v) => update({ furnishing: v })}
        >
          <SelectTrigger size="sm" className="w-[160px]">
            <SelectValue placeholder="Any furnishing" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any furnishing</SelectItem>
            <SelectItem value="unfurnished">Unfurnished</SelectItem>
            <SelectItem value="semi_furnished">Semi furnished</SelectItem>
            <SelectItem value="fully_furnished">Fully furnished</SelectItem>
          </SelectContent>
        </Select>

        {active.length ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ('')
              startTransition(() => router.push(pathname, { scroll: false }))
            }}
          >
            <X className="size-3.5" />
            Clear {active.length}
          </Button>
        ) : null}

        {pending ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : null}
      </div>
    </div>
  )
}
