import Link from 'next/link'
import {
  ArrowRight,
  Building2,
  FileCheck2,
  KeyRound,
  Receipt,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import { sql } from '@/lib/db'
import { listingFacets, searchListings } from '@/lib/repos/listings'
import { number } from '@/lib/format'
import { HeroSearch } from '@/components/hero-search'
import { ListingCard } from '@/components/listings/listing-card'
import { Button } from '@/components/ui/button'

export default async function HomePage() {
  const [featured, facets, s] = await Promise.all([
    searchListings({ pageSize: 6, sort: 'newest' }),
    listingFacets(),
    siteStats(),
  ])

  return (
    <>
      {/* hero */}
      <section className="border-b bg-gradient-to-b from-primary/5 to-transparent">
        <div className="mx-auto max-w-5xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <p className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            Every owner and every buyer is identity-verified
          </p>

          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Find a home, or run a portfolio of them
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-pretty text-muted-foreground">
            A marketplace where nobody wastes anybody&apos;s time, and the
            property management software that runs behind it.
          </p>

          <div className="mx-auto mt-8 max-w-3xl">
            <HeroSearch cities={facets.cities.map((c) => c.city)} />
          </div>

          <dl className="mx-auto mt-8 grid max-w-2xl grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat value={number(s.listings)} label="live listings" />
            <Stat value={number(s.cities)} label="cities" />
            <Stat value={number(s.units)} label="units managed" />
            <Stat value={number(s.verified)} label="verified people" />
          </dl>
        </div>
      </section>

      {/* featured */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Recently listed
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Fresh on the market across {number(s.cities)} cities
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/listings">
              See all
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.items.map((l) => (
            <ListingCard key={l.id} listing={l} />
          ))}
        </div>
      </section>

      {/* how verification works */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
          <h2 className="text-center text-xl font-semibold tracking-tight">
            Why nobody here wastes your time
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-sm text-muted-foreground">
            Verification gates both sides. Owners only hear from people who have
            proven who they are — and you only see listings from owners who have
            done the same.
          </p>

          <ol className="mt-8 grid gap-4 sm:grid-cols-3">
            <Step
              n={1}
              icon={<ShieldCheck className="size-4" />}
              title="Verify your identity"
              body="Aadhaar, PAN or a driving licence. Takes under a minute, and we never store the full number."
            />
            <Step
              n={2}
              icon={<FileCheck2 className="size-4" />}
              title="Owners verify papers"
              body="Anyone listing a property also submits registration documents before they can publish."
            />
            <Step
              n={3}
              icon={<KeyRound className="size-4" />}
              title="Talk directly"
              body="Contact details unlock, you message the owner, and you book a viewing worth travelling to."
            />
          </ol>
        </div>
      </section>

      {/* for landlords */}
      <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border bg-card p-8 sm:p-10">
          <div className="grid gap-8 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium tracking-wide text-primary uppercase">
                For landlords and managers
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-balance">
                Your vacancies and your paperwork, in one place
              </h2>
              <p className="mt-3 text-muted-foreground">
                List an empty unit to the marketplace in one click, turn a good
                enquiry straight into a lease, then bill rent and handle repairs
                without leaving the app.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild>
                  <Link href="/signup">Start managing</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/login">See the demo</Link>
                </Button>
              </div>
            </div>

            <ul className="grid gap-3">
              <Feature
                icon={<Building2 className="size-4" />}
                title="Publish a vacancy"
                body="The empty unit and the public listing are the same record, so they never drift apart."
              />
              <Feature
                icon={<Receipt className="size-4" />}
                title="Rent that reconciles"
                body="Monthly invoices, partial payments, aging and receipts — balances fall out of the data."
              />
              <Feature
                icon={<Wrench className="size-4" />}
                title="Repairs with a thread"
                body="Tenant reports it, you assign a vendor, everyone can see what was said and what it cost."
              />
            </ul>
          </div>
        </div>
      </section>
    </>
  )
}

type SiteStats = {
  listings: number
  cities: number
  units: number
  verified: number
}

async function siteStats(): Promise<SiteStats> {
  const rows = (await sql`
    SELECT
      (SELECT count(*) FROM listings WHERE status = 'published')::int AS listings,
      (SELECT count(DISTINCT city) FROM listings WHERE status = 'published')::int AS cities,
      (SELECT count(*) FROM units)::int AS units,
      (SELECT count(*) FROM users WHERE trust_level <> 'unverified')::int AS verified
  `) as SiteStats[]
  return rows[0]
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt className="tnum text-2xl font-semibold">{value}</dt>
      <dd className="text-xs text-muted-foreground">{label}</dd>
    </div>
  )
}

function Step({
  n,
  icon,
  title,
  body,
}: {
  n: number
  icon: React.ReactNode
  title: string
  body: string
}) {
  return (
    <li className="rounded-xl border bg-background p-5">
      <div className="flex items-center gap-2">
        <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
          {icon}
        </span>
        <span className="text-xs font-medium text-muted-foreground">
          Step {n}
        </span>
      </div>
      <h3 className="mt-3 font-medium">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </li>
  )
}

function Feature({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode
  title: string
  body: string
}) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </span>
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-sm text-muted-foreground">{body}</p>
      </div>
    </li>
  )
}
