import type { Metadata } from 'next'
import Link from 'next/link'
import { MessageSquare, Wrench } from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import { listRequests, maintenanceCounts } from '@/lib/repos/maintenance'
import { date, label, money, relativeDays } from '@/lib/format'
import { EmptyState, PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'

export const metadata: Metadata = { title: 'Maintenance' }

export default async function MaintenancePage(
  props: PageProps<'/maintenance'>,
) {
  const ctx = await requireOrg()
  const sp = await props.searchParams
  const one = (k: string) => {
    const v = sp[k]
    return Array.isArray(v) ? v[0] : v
  }

  const status = one('status') ?? 'all'
  const priority = one('priority')

  const [requests, counts] = await Promise.all([
    listRequests(ctx, { status, priority, q: one('q') }),
    maintenanceCounts(ctx),
  ])

  const tabs = [
    { value: 'all', label: 'All', n: undefined as number | undefined },
    { value: 'open', label: 'Open', n: counts.open },
    { value: 'assigned', label: 'Assigned', n: counts.assigned },
    { value: 'in_progress', label: 'In progress', n: counts.in_progress },
    { value: 'resolved', label: 'Resolved', n: counts.resolved },
  ]

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <PageHeader
        title="Maintenance"
        subtitle={`${counts.open + counts.assigned + counts.in_progress} open · ${counts.urgent} urgent · ${counts.avg_days.toFixed(1)} days average to resolve`}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => {
          const active = status === t.value && !priority
          return (
            <Link
              key={t.value}
              href={t.value === 'all' ? '/maintenance' : `/maintenance?status=${t.value}`}
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                active
                  ? 'border-primary bg-primary/10 font-medium text-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              {t.label}
              {t.n !== undefined ? (
                <span className="tnum ml-1.5 text-xs opacity-70">{t.n}</span>
              ) : null}
            </Link>
          )
        })}
        <Link
          href="/maintenance?priority=urgent"
          className={`rounded-full border px-3 py-1 text-sm transition-colors ${
            priority === 'urgent'
              ? 'border-destructive bg-destructive/10 font-medium text-destructive'
              : 'text-muted-foreground hover:bg-accent hover:text-foreground'
          }`}
        >
          Urgent
          <span className="tnum ml-1.5 text-xs opacity-70">{counts.urgent}</span>
        </Link>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          icon={<Wrench className="mx-auto size-8" />}
          title="Nothing to fix"
          hint="No work orders match this filter."
        />
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {requests.map((r) => (
            <li key={r.id}>
              <Link
                href={`/maintenance/${r.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-accent/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-medium">{r.title}</p>
                    {r.priority === 'emergency' || r.priority === 'high' ? (
                      <StatusBadge status={r.priority} />
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.property} · {r.unit} · {label(r.category)}
                    {r.vendor ? ` · ${r.vendor}` : ''}
                  </p>
                </div>

                {r.comments > 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <MessageSquare className="size-3.5" />
                    {r.comments}
                  </span>
                ) : null}

                <div className="w-24 text-right">
                  {r.cost ? (
                    <p className="tnum text-sm">{money(r.cost)}</p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {r.status === 'resolved' && r.closed_at
                      ? date(r.closed_at)
                      : relativeDays(r.opened_at)}
                  </p>
                </div>

                <StatusBadge status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
