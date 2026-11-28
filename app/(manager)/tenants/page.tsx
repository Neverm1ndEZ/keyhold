import type { Metadata } from 'next'
import { KeyRound, Mail, Phone, Users, Wrench } from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import { listTenants } from '@/lib/repos/leases'
import { date, initials, money, relativeDays } from '@/lib/format'
import { EmptyState, PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'

export const metadata: Metadata = { title: 'Tenants' }

export default async function TenantsPage(props: PageProps<'/tenants'>) {
  const ctx = await requireOrg()
  const sp = await props.searchParams
  const q = Array.isArray(sp.q) ? sp.q[0] : sp.q
  const tenants = await listTenants(ctx, { q })

  const withLogin = tenants.filter((t) => t.has_login).length

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <PageHeader
        title="Tenants"
        subtitle={`${tenants.length} people · ${withLogin} with portal access`}
      />

      {tenants.length === 0 ? (
        <EmptyState
          icon={<Users className="mx-auto size-8" />}
          title="No tenants yet"
          hint="Tenants appear here once a lease is created."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tenants.map((t) => (
            <li key={t.id} className="rounded-xl border bg-card p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-medium">
                  {initials(t.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-medium">{t.name}</p>
                    {t.has_login ? (
                      <KeyRound
                        className="size-3 shrink-0 text-emerald-600"
                        aria-label="Has portal access"
                      />
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.property ? `${t.property} · ${t.unit}` : 'No active lease'}
                  </p>
                </div>
                {t.lease_status ? <StatusBadge status={t.lease_status} /> : null}
              </div>

              <div className="mt-3 space-y-1 border-t pt-3 text-xs text-muted-foreground">
                <a
                  href={`mailto:${t.email}`}
                  className="flex items-center gap-1.5 hover:text-foreground"
                >
                  <Mail className="size-3" />
                  <span className="truncate">{t.email}</span>
                </a>
                {t.phone ? (
                  <a
                    href={`tel:${t.phone}`}
                    className="flex items-center gap-1.5 hover:text-foreground"
                  >
                    <Phone className="size-3" />
                    {t.phone}
                  </a>
                ) : null}
              </div>

              <div className="mt-3 flex items-center justify-between border-t pt-3 text-sm">
                <div>
                  {t.rent_amount ? (
                    <p className="tnum font-medium">{money(t.rent_amount)}</p>
                  ) : null}
                  {t.end_date ? (
                    <p className="text-xs text-muted-foreground">
                      until {date(t.end_date)} · {relativeDays(t.end_date)}
                    </p>
                  ) : null}
                </div>
                <div className="text-right">
                  {t.outstanding > 0 ? (
                    <p className="tnum text-sm font-medium text-destructive">
                      {money(t.outstanding)}
                    </p>
                  ) : null}
                  {t.open_requests > 0 ? (
                    <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Wrench className="size-3" />
                      {t.open_requests} open
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
