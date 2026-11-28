import { sql } from '../db'
import type {
  Furnishing,
  ListingKind,
  ListingStatus,
} from '../types'

export type ListingCard = {
  id: string
  kind: ListingKind
  title: string
  price: string
  deposit: string | null
  locality: string
  city: string
  bedrooms: number
  bathrooms: number
  sqft: number
  furnishing: Furnishing
  image_urls: string[]
  papers_verified: boolean
  published_at: string
  owner_name: string
  owner_trust: string
  from_portfolio: boolean
}

export type ListingDetail = ListingCard & {
  description: string
  address: string
  state: string
  pincode: string
  available_from: string | null
  amenities: string[]
  view_count: number
  status: ListingStatus
  owner_user_id: string
  owner_email: string
  owner_phone: string | null
  org_name: string | null
}

export type ListingFilters = {
  q?: string
  city?: string
  locality?: string
  kind?: ListingKind
  minPrice?: number
  maxPrice?: number
  bhk?: number
  furnishing?: Furnishing
  sort?: string
  page?: number
  pageSize?: number
}

/**
 * Whitelisted sort. The key comes from a query string, so it is never
 * interpolated — it only ever selects one of these fixed fragments.
 */
const SORTS: Record<string, string> = {
  newest: 'l.published_at DESC',
  price_asc: 'l.price ASC',
  price_desc: 'l.price DESC',
  area_desc: 'l.sqft DESC',
}
export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'area_desc', label: 'Largest first' },
]

export type Paged<T> = {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

/**
 * Public listing search.
 *
 * Built with positional parameters rather than the tagged template because the
 * WHERE clause is assembled from whichever filters are present. Every user
 * value still goes through a placeholder; only the whitelisted ORDER BY above
 * is ever concatenated.
 */
export async function searchListings(
  f: ListingFilters,
): Promise<Paged<ListingCard>> {
  const page = Math.max(1, f.page ?? 1)
  const pageSize = Math.min(48, Math.max(1, f.pageSize ?? 12))
  const where: string[] = [`l.status = 'published'`]
  const p: unknown[] = []
  const add = (v: unknown) => `$${p.push(v)}`

  if (f.city) where.push(`l.city = ${add(f.city)}`)
  if (f.locality) where.push(`l.locality = ${add(f.locality)}`)
  if (f.kind) where.push(`l.kind = ${add(f.kind)}::listing_kind`)
  if (f.furnishing) where.push(`l.furnishing = ${add(f.furnishing)}::furnishing`)
  if (f.bhk) {
    // 4 means "4 or more" — nobody filtering for a big flat wants exactly four.
    where.push(f.bhk >= 4 ? `l.bedrooms >= ${add(f.bhk)}` : `l.bedrooms = ${add(f.bhk)}`)
  }
  if (f.minPrice) where.push(`l.price >= ${add(f.minPrice)}`)
  if (f.maxPrice) where.push(`l.price <= ${add(f.maxPrice)}`)
  if (f.q?.trim()) {
    const term = `%${f.q.trim()}%`
    where.push(
      `(l.title ILIKE ${add(term)} OR l.locality ILIKE ${add(term)} OR l.city ILIKE ${add(term)} OR l.address ILIKE ${add(term)})`,
    )
  }

  const clause = where.join(' AND ')
  const order = SORTS[f.sort ?? 'newest'] ?? SORTS.newest

  const countRows = (await sql.query(
    `SELECT count(*)::int AS n FROM listings l WHERE ${clause}`,
    p,
  )) as { n: number }[]
  const total = countRows[0]?.n ?? 0

  const limit = add(pageSize)
  const offset = add((page - 1) * pageSize)

  const items = (await sql.query(
    `SELECT l.id, l.kind, l.title, l.price, l.deposit, l.locality, l.city,
            l.bedrooms, l.bathrooms, l.sqft, l.furnishing, l.image_urls,
            l.papers_verified, l.published_at,
            u.full_name AS owner_name, u.trust_level AS owner_trust,
            (l.unit_id IS NOT NULL) AS from_portfolio
     FROM listings l
     JOIN users u ON u.id = l.owner_user_id
     WHERE ${clause}
     ORDER BY ${order}
     LIMIT ${limit} OFFSET ${offset}`,
    p,
  )) as ListingCard[]

  return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
}

export async function getListing(id: string): Promise<ListingDetail | null> {
  const rows = (await sql`
    SELECT l.*, u.full_name AS owner_name, u.trust_level AS owner_trust,
           u.email AS owner_email, u.phone AS owner_phone,
           o.name AS org_name,
           (l.unit_id IS NOT NULL) AS from_portfolio
    FROM listings l
    JOIN users u ON u.id = l.owner_user_id
    LEFT JOIN orgs o ON o.id = l.org_id
    WHERE l.id = ${id}
  `) as ListingDetail[]
  return rows[0] ?? null
}

/** Facets for the filter bar — derived from live data, not hardcoded. */
export async function listingFacets() {
  const cities = (await sql`
    SELECT city, count(*)::int AS n
    FROM listings WHERE status = 'published'
    GROUP BY city ORDER BY n DESC
  `) as { city: string; n: number }[]

  const localities = (await sql`
    SELECT DISTINCT city, locality
    FROM listings WHERE status = 'published'
    ORDER BY city, locality
  `) as { city: string; locality: string }[]

  return { cities, localities }
}

export async function similarListings(
  listing: Pick<ListingDetail, 'id' | 'city' | 'kind' | 'bedrooms'>,
): Promise<ListingCard[]> {
  return (await sql`
    SELECT l.id, l.kind, l.title, l.price, l.deposit, l.locality, l.city,
           l.bedrooms, l.bathrooms, l.sqft, l.furnishing, l.image_urls,
           l.papers_verified, l.published_at,
           u.full_name AS owner_name, u.trust_level AS owner_trust,
           (l.unit_id IS NOT NULL) AS from_portfolio
    FROM listings l
    JOIN users u ON u.id = l.owner_user_id
    WHERE l.status = 'published'
      AND l.id <> ${listing.id}
      AND l.city = ${listing.city}
      AND l.kind = ${listing.kind}::listing_kind
    ORDER BY abs(l.bedrooms - ${listing.bedrooms}), l.published_at DESC
    LIMIT 3
  `) as ListingCard[]
}

/**
 * View counter. Deliberately fire-and-forget at the call site: a failed
 * increment must never take down the listing page.
 */
export async function bumpViewCount(id: string): Promise<void> {
  await sql`UPDATE listings SET view_count = view_count + 1 WHERE id = ${id}`
}

export async function savedListingIds(userId: string): Promise<Set<string>> {
  const rows = (await sql`
    SELECT listing_id FROM saved_listings WHERE user_id = ${userId}
  `) as { listing_id: string }[]
  return new Set(rows.map((r) => r.listing_id))
}
