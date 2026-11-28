import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, MapPin, TrendingDown, TrendingUp } from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import {
  getProperty,
  listUnits,
  propertyFinancials,
} from '@/lib/repos/properties'
import { area, date, label, money, moneyShort, relativeDays } from '@/lib/format'
import { PageHeader } from '@/components/page-header'
import { PublishVacancyButton } from '@/components/publish-vacancy-button'
import { StatusBadge } from '@/components/status-badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export async function generateMetadata(
  props: PageProps<'/properties/[id]'>,
): Promise<Metadata> {
  const ctx = await requireOrg()
  const { id } = await props.params
  const property = await getProperty(ctx, id)
  return { title: property?.name ?? 'Property' }
}

export default async function PropertyPage(
  props: PageProps<'/properties/[id]'>,
) {
  const ctx = await requireOrg()
  const { id } = await props.params

  const property = await getProperty(ctx, id)
  if (!property) notFound()

  const [units, financials] = await Promise.all([
    listUnits(ctx, id),
    propertyFinancials(ctx, id),
  ])

  const occupied = units.filter((u) => u.status === 'occupied').length
  const rentRoll = units.reduce((a, u) => a + (u.rent_amount ?? 0), 0)

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <Link
        href="/properties"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Properties
      </Link>

      <div className="mb-6 grid gap-5 sm:grid-cols-[240px_1fr]">
        <div className="relative aspect-4/3 overflow-hidden rounded-xl bg-muted">
          {property.image_urls[0] ? (
            <Image
              src={property.image_urls[0]}
              alt=""
              fill
              sizes="240px"
              className="object-cover"
            />
          ) : null}
        </div>

        <div>
          <PageHeader
            title={property.name}
            subtitle={undefined}
          />
          <p className="-mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5" />
            {property.address}, {property.locality}, {property.city}{' '}
            {property.pincode}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {label(property.type)}
            {property.year_built ? ` · built ${property.year_built}` : ''}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Mini label="Units" value={`${occupied}/${units.length}`} sub="occupied" />
            <Mini label="Rent roll" value={moneyShort(rentRoll)} sub="per month" />
            <Mini
              label="Collected"
              value={moneyShort(financials.collected_12m)}
              sub="last 12 months"
            />
            <Mini
              label="NOI"
              value={moneyShort(financials.noi_12m)}
              sub={`after ${moneyShort(financials.expenses_12m)} costs`}
              tone={financials.noi_12m >= 0 ? 'good' : 'bad'}
            />
          </div>
        </div>
      </div>

      <section className="rounded-xl border bg-card">
        <header className="border-b px-4 py-3">
          <h2 className="text-sm font-medium">Units</h2>
        </header>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Unit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead className="text-right">Rent</TableHead>
                <TableHead>Lease ends</TableHead>
                <TableHead className="text-right">Marketplace</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {units.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium">{u.unit_number}</p>
                    <p className="text-xs text-muted-foreground">
                      {u.bedrooms} BHK · {area(u.sqft)}
                    </p>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={u.status} />
                  </TableCell>
                  <TableCell>
                    {u.tenant ? (
                      <span className="text-sm">{u.tenant}</span>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="tnum text-right">
                    {u.rent_amount ? (
                      money(u.rent_amount)
                    ) : (
                      <span className="text-muted-foreground">
                        {money(u.market_rent)}
                        <span className="block text-xs">asking</span>
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {u.lease_end ? (
                      <>
                        <p className="text-sm">{date(u.lease_end)}</p>
                        <p className="text-xs text-muted-foreground">
                          {relativeDays(u.lease_end)}
                        </p>
                      </>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {u.status === 'vacant' ? (
                      <div className="flex justify-end">
                        <PublishVacancyButton
                          unitId={u.id}
                          listingId={u.listing_id}
                        />
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  )
}

function Mini({
  label: text,
  value,
  sub,
  tone,
}: {
  label: string
  value: string
  sub: string
  tone?: 'good' | 'bad'
}) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{text}</p>
      <p
        className={`tnum mt-0.5 font-semibold ${
          tone === 'bad' ? 'text-destructive' : ''
        }`}
      >
        {tone === 'good' ? (
          <TrendingUp className="mr-1 inline size-3.5 text-emerald-600" />
        ) : tone === 'bad' ? (
          <TrendingDown className="mr-1 inline size-3.5" />
        ) : null}
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{sub}</p>
    </div>
  )
}
