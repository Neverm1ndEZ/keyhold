import type { Metadata } from 'next'
import Link from 'next/link'
import { FileText } from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import { leaseCounts, listLeases } from '@/lib/repos/leases'
import { date, money, relativeDays } from '@/lib/format'
import { EmptyState, PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'

export const metadata: Metadata = { title: 'Leases' }

export default async function LeasesPage(props: PageProps<'/leases'>) {
  const ctx = await requireOrg()
  const sp = await props.searchParams
  const one = (k: string) => {
    const v = sp[k]
    return Array.isArray(v) ? v[0] : v
  }
  const status = one('status') ?? 'all'
  const filter = one('filter')

  const [leases, counts] = await Promise.all([
    listLeases(ctx, { status, filter, q: one('q') }),
    leaseCounts(ctx),
  ])

  const tabs = [
    { href: '/leases', label: 'All', active: status === 'all' && !filter },
    { href: '/leases?filter=expiring', label: `Expiring soon (${counts.expiring})`, active: filter === 'expiring' },
    { href: '/leases?status=active', label: `Active (${counts.active})`, active: status === 'active' },
    { href: '/leases?status=upcoming', label: `Upcoming (${counts.upcoming})`, active: status === 'upcoming' },
    { href: '/leases?status=ended', label: `Ended (${counts.ended})`, active: status === 'ended' },
  ]

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <PageHeader
        title="Leases"
        subtitle={`${counts.active} active · ${counts.expiring} up for renewal in the next 60 days`}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              t.active
                ? 'border-primary bg-primary/10 font-medium text-primary'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {leases.length === 0 ? (
        <EmptyState
          icon={<FileText className="mx-auto size-8" />}
          title="No leases here"
          hint="Convert an enquiry on a published vacancy to create one."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Term</TableHead>
                  <TableHead className="text-right">Rent</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leases.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <p className="font-medium">{l.tenant}</p>
                      <p className="text-xs text-muted-foreground">
                        {l.property} · {l.unit}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {date(l.start_date)} – {date(l.end_date)}
                      {l.status === 'active' && l.days_to_end <= 60 ? (
                        <span className="block text-xs text-amber-600">
                          ends {relativeDays(l.end_date)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="tnum text-right text-sm">
                      {money(l.rent_amount)}
                      <span className="block text-xs text-muted-foreground">
                        due day {l.rent_due_day}
                      </span>
                    </TableCell>
                    <TableCell className="tnum text-right text-sm">
                      {l.outstanding > 0 ? (
                        <span className="font-medium text-destructive">
                          {money(l.outstanding)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={l.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  )
}
