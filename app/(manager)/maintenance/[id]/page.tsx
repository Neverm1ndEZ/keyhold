import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Building2, Phone, User } from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import {
  getRequest,
  listVendors,
  requestComments,
} from '@/lib/repos/maintenance'
import { date, label, money } from '@/lib/format'
import {
  AssignVendor,
  CommentThread,
  StatusControls,
} from '@/components/maintenance-workflow'
import { StatusBadge } from '@/components/status-badge'

export async function generateMetadata(
  props: PageProps<'/maintenance/[id]'>,
): Promise<Metadata> {
  const ctx = await requireOrg()
  const { id } = await props.params
  const r = await getRequest(ctx, id)
  return { title: r?.title ?? 'Work order' }
}

export default async function RequestPage(
  props: PageProps<'/maintenance/[id]'>,
) {
  const ctx = await requireOrg()
  const { id } = await props.params

  const request = await getRequest(ctx, id)
  if (!request) notFound()

  const [comments, vendors] = await Promise.all([
    requestComments(id),
    listVendors(ctx, request.category),
  ])

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <Link
        href="/maintenance"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Maintenance
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={request.status} />
            <StatusBadge status={request.priority} />
            <span className="text-sm text-muted-foreground">
              {label(request.category)}
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight">
            {request.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Opened {date(request.opened_at)}
            {request.raised_by ? ` by ${request.raised_by}` : ''}
            {request.closed_at ? ` · resolved ${date(request.closed_at)}` : ''}
          </p>

          <p className="mt-4 rounded-lg border bg-muted/30 p-4 text-sm whitespace-pre-line">
            {request.description}
          </p>

          <h2 className="mt-8 mb-3 text-sm font-medium">Activity</h2>
          <CommentThread requestId={request.id} comments={comments} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-xl border bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">Details</h2>
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-start gap-2">
                <Building2 className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="sr-only">Location</dt>
                  <dd>
                    {request.property}
                    <span className="block text-xs text-muted-foreground">
                      Unit {request.unit}
                    </span>
                  </dd>
                </div>
              </div>
              {request.tenant ? (
                <div className="flex items-start gap-2">
                  <User className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <div>
                    <dt className="sr-only">Tenant</dt>
                    <dd>{request.tenant}</dd>
                  </div>
                </div>
              ) : null}
              {request.vendor ? (
                <div className="flex items-start gap-2">
                  <Phone className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <div>
                    <dt className="sr-only">Vendor</dt>
                    <dd>{request.vendor}</dd>
                  </div>
                </div>
              ) : null}
              {request.cost ? (
                <div className="border-t pt-2.5">
                  <dt className="text-xs text-muted-foreground">Cost</dt>
                  <dd className="tnum font-medium">{money(request.cost)}</dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="rounded-xl border bg-card p-4">
            <AssignVendor
              requestId={request.id}
              vendors={vendors}
              currentVendorId={request.vendor_id}
            />
          </div>

          <div className="rounded-xl border bg-card p-4">
            <StatusControls requestId={request.id} status={request.status} />
          </div>
        </aside>
      </div>
    </div>
  )
}
