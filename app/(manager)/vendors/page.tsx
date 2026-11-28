import type { Metadata } from 'next'
import { Mail, Phone, Wrench } from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import { listVendors, type VendorRow } from '@/lib/repos/maintenance'
import { label, number } from '@/lib/format'
import { EmptyState, PageHeader } from '@/components/page-header'

export const metadata: Metadata = { title: 'Vendors' }

export default async function VendorsPage() {
  const ctx = await requireOrg()
  const vendors = await listVendors(ctx)

  const byTrade = new Map<string, VendorRow[]>()
  for (const v of vendors) {
    const list = byTrade.get(v.trade) ?? []
    list.push(v)
    byTrade.set(v.trade, list)
  }

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <PageHeader
        title="Vendors"
        subtitle={`${vendors.length} contractors across ${byTrade.size} trades`}
      />

      {vendors.length === 0 ? (
        <EmptyState
          icon={<Wrench className="mx-auto size-8" />}
          title="No vendors yet"
          hint="Add contractors so you can assign them to work orders."
        />
      ) : (
        <div className="space-y-6">
          {[...byTrade.entries()].map(([trade, list]) => (
            <section key={trade}>
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">
                {label(trade)}
              </h2>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((v) => (
                  <li
                    key={v.id}
                    className="flex items-center gap-3 rounded-xl border bg-card p-3"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <Wrench className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{v.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {number(v.jobs)} job{v.jobs === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {v.phone ? (
                        <a
                          href={`tel:${v.phone}`}
                          className="grid size-8 place-items-center rounded-md border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          aria-label={`Call ${v.name}`}
                        >
                          <Phone className="size-3.5" />
                        </a>
                      ) : null}
                      {v.email ? (
                        <a
                          href={`mailto:${v.email}`}
                          className="grid size-8 place-items-center rounded-md border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          aria-label={`Email ${v.name}`}
                        >
                          <Mail className="size-3.5" />
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
