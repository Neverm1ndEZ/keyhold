import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Building2, DoorOpen, Wrench } from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import { listProperties, orgCities } from '@/lib/repos/properties'
import { label, moneyShort, number } from '@/lib/format'
import { EmptyState, PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Properties' }

export default async function PropertiesPage(
  props: PageProps<'/properties'>,
) {
  const ctx = await requireOrg()
  const sp = await props.searchParams
  const one = (k: string) => {
    const v = sp[k]
    return Array.isArray(v) ? v[0] : v
  }

  const filters = { q: one('q'), city: one('city'), status: one('status') }
  const [properties, cities] = await Promise.all([
    listProperties(ctx, filters),
    orgCities(ctx),
  ])

  const totals = properties.reduce(
    (a, p) => ({
      units: a.units + p.units,
      vacant: a.vacant + p.vacant,
      rent: a.rent + p.monthly_rent,
    }),
    { units: 0, vacant: 0, rent: 0 },
  )

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <PageHeader
        title="Properties"
        subtitle={`${properties.length} properties · ${number(totals.units)} units · ${moneyShort(totals.rent)} monthly rent roll`}
      />

      <div className="mb-5 flex flex-wrap gap-2">
        <FilterChip href="/properties" active={!filters.city && !filters.status}>
          All
        </FilterChip>
        <FilterChip
          href="/properties?status=vacant"
          active={filters.status === 'vacant'}
        >
          Has vacancies ({totals.vacant})
        </FilterChip>
        {cities.map((c) => (
          <FilterChip
            key={c}
            href={`/properties?city=${encodeURIComponent(c)}`}
            active={filters.city === c}
          >
            {c}
          </FilterChip>
        ))}
      </div>

      {properties.length === 0 ? (
        <EmptyState
          icon={<Building2 className="mx-auto size-8" />}
          title="No properties match"
          hint="Try clearing the filter, or add your first property to get started."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link href="/properties">Clear filters</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {properties.map((p) => {
            const occupancy = p.units
              ? Math.round((p.occupied / p.units) * 100)
              : 0
            return (
              <Link
                key={p.id}
                href={`/properties/${p.id}`}
                className="group overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-16/9 bg-muted">
                  {p.image_urls[0] ? (
                    <Image
                      src={p.image_urls[0]}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 100vw, 33vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : null}
                  {p.vacant > 0 ? (
                    <Badge className="absolute top-2.5 left-2.5 gap-1 bg-amber-500 text-white hover:bg-amber-500">
                      <DoorOpen className="size-3" />
                      {p.vacant} vacant
                    </Badge>
                  ) : null}
                </div>

                <div className="space-y-3 p-4">
                  <div>
                    <h2 className="truncate font-medium">{p.name}</h2>
                    <p className="truncate text-sm text-muted-foreground">
                      {p.locality}, {p.city} · {label(p.type)}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        {p.occupied}/{p.units} occupied
                      </span>
                      <span className="tnum font-medium">{occupancy}%</span>
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                      role="presentation"
                    >
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${occupancy}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t pt-3">
                    <p className="tnum text-sm font-medium">
                      {moneyShort(p.monthly_rent)}
                      <span className="text-xs font-normal text-muted-foreground">
                        /mo
                      </span>
                    </p>
                    {p.open_work_orders > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Wrench className="size-3" />
                        {p.open_work_orders}
                      </span>
                    ) : null}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

function FilterChip({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1 text-sm transition-colors ${
        active
          ? 'border-primary bg-primary/10 font-medium text-primary'
          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
      }`}
    >
      {children}
    </Link>
  )
}
