/** Formatting helpers. India-local: ₹, lakh/crore, DD MMM YYYY. */

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

export function money(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  return inr.format(Number(value))
}

/**
 * Compact Indian money: ₹1.2 Cr, ₹85 L, ₹45,000.
 *
 * Intl's `notation: 'compact'` with en-IN gives "1.2 Cr" in modern runtimes but
 * is inconsistent across them, and sale prices are the one place a property app
 * cannot afford to render the wrong order of magnitude. Doing the arithmetic
 * ourselves is three lines and always right.
 */
export function moneyShort(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs >= 1e7) return `${sign}₹${trim(abs / 1e7)} Cr`
  if (abs >= 1e5) return `${sign}₹${trim(abs / 1e5)} L`
  if (abs >= 1e3) return `${sign}₹${new Intl.NumberFormat('en-IN').format(Math.round(abs))}`
  return `${sign}₹${Math.round(abs)}`
}

function trim(n: number): string {
  return n.toFixed(n < 10 ? 2 : 1).replace(/\.?0+$/, '')
}

export function number(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  return new Intl.NumberFormat('en-IN').format(Number(value))
}

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

export function date(value: string | Date | null | undefined): string {
  if (!value) return '—'
  return dateFmt.format(new Date(value))
}

export function monthLabel(value: string | Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    year: '2-digit',
  }).format(new Date(value))
}

/** "in 12 days", "3 days ago", "today". */
export function relativeDays(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const days = daysUntil(value)
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days === -1) return 'yesterday'
  return days > 0 ? `in ${days} days` : `${-days} days ago`
}

export function daysUntil(value: string | Date): number {
  const target = new Date(value)
  const a = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
  const now = new Date()
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((a - b) / 86400000)
}

export function area(sqft: number | null | undefined): string {
  return sqft ? `${new Intl.NumberFormat('en-IN').format(sqft)} sq ft` : '—'
}

export function bhk(bedrooms: number): string {
  return `${bedrooms} BHK`
}

/** snake_case enum value to human label. */
export function label(value: string | null | undefined): string {
  if (!value) return '—'
  return value.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

/**
 * Masked document number for display: XXXX XXXX 1234.
 *
 * Lives here rather than in lib/verification.ts because that module imports
 * node:crypto, which cannot be pulled into a client component.
 */
export function maskDocument(
  kind: 'aadhaar' | 'pan' | 'dl' | 'property_papers',
  last4: string,
): string {
  if (kind === 'aadhaar') return `XXXX XXXX ${last4}`
  if (kind === 'pan') return `XXXXX${last4}`
  return `XXXX${last4}`
}
