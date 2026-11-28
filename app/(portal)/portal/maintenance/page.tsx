import type { Metadata } from 'next'
import { Wrench } from 'lucide-react'
import { optionalTenant } from '@/lib/auth'
import { portalRequests } from '@/lib/repos/portal'
import { requestComments } from '@/lib/repos/maintenance'
import { date, label, relativeDays } from '@/lib/format'
import { CommentThread } from '@/components/maintenance-workflow'
import { NoTenancy } from '@/components/no-tenancy'
import { EmptyState, PageHeader } from '@/components/page-header'
import { RaiseRequestDialog } from '@/components/raise-request-dialog'
import { StatusBadge } from '@/components/status-badge'

export const metadata: Metadata = { title: 'Repairs' }

export default async function PortalMaintenancePage() {
  const ctx = await optionalTenant()
  if (!ctx) return <NoTenancy />

  const requests = await portalRequests(ctx)
  const threads = await Promise.all(requests.map((r) => requestComments(r.id)))

  const open = requests.filter((r) => r.status !== 'resolved').length

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Repairs"
        subtitle={
          requests.length
            ? `${open} open · ${requests.length - open} resolved`
            : undefined
        }
        actions={<RaiseRequestDialog />}
      />

      {requests.length === 0 ? (
        <EmptyState
          icon={<Wrench className="mx-auto size-8" />}
          title="Nothing reported"
          hint="Something broken? Tell your manager here and track it until it is fixed."
          action={<RaiseRequestDialog />}
        />
      ) : (
        <ul className="space-y-4">
          {requests.map((r, i) => (
            <li key={r.id} className="rounded-xl border bg-card">
              <header className="flex flex-wrap items-start gap-2 border-b px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {label(r.category)} · raised {relativeDays(r.opened_at)}
                    {r.vendor ? ` · ${r.vendor} assigned` : ''}
                    {r.closed_at ? ` · fixed ${date(r.closed_at)}` : ''}
                  </p>
                </div>
                <StatusBadge status={r.status} />
              </header>

              <div className="px-4 py-3">
                <CommentThread
                  requestId={r.id}
                  comments={threads[i]}
                  as="tenant"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
