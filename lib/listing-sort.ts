/**
 * Sort options for the listing search.
 *
 * Deliberately NOT in lib/repos/listings.ts. The filter bar is a client
 * component, and importing this list from the repo dragged lib/db.ts — the
 * Neon client and its connection logic — into the browser bundle, where it
 * threw on module evaluation because DATABASE_URL does not exist there.
 *
 * Anything a client component needs lives in a module with no database import.
 */
export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'area_desc', label: 'Largest first' },
] as const

export type SortKey = (typeof SORT_OPTIONS)[number]['value']
