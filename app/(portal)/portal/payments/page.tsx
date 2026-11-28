import type { Metadata } from 'next'
import { Receipt } from 'lucide-react'
import { optionalTenant } from '@/lib/auth'
import { portalInvoices, tenancySummary } from '@/lib/repos/portal'
import { date, money, monthLabel } from '@/lib/format'
import { NoTenancy } from '@/components/no-tenancy'
import { EmptyState, PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export const metadata: Metadata = { title: 'Rent' }

export default async function PortalPaymentsPage() {
  const ctx = await optionalTenant()
  if (!ctx) return <NoTenancy />

  const [invoices, summary] = await Promise.all([
    portalInvoices(ctx),
    tenancySummary(ctx),
  ])

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Rent"
        subtitle={
          summary && summary.balance > 0
            ? `${money(summary.balance)} outstanding`
            : 'Fully paid up'
        }
      />

      <div className="mb-5 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        Online payment is a demo in this build. Rent is recorded by your manager
        once it reaches the account — Razorpay would slot in here, with UPI as
        the default method.
      </div>

      {invoices.length === 0 ? (
        <EmptyState
          icon={<Receipt className="mx-auto size-8" />}
          title="No rent raised yet"
          hint="Invoices appear here once your manager generates them."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="text-right">Rent</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="font-medium">
                    {monthLabel(i.period_month)}
                  </TableCell>
                  <TableCell className="text-sm">{date(i.due_date)}</TableCell>
                  <TableCell className="tnum text-right text-sm">
                    {money(i.amount_due)}
                  </TableCell>
                  <TableCell className="tnum text-right text-sm">
                    {i.paid > 0 ? money(i.paid) : '—'}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={i.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
