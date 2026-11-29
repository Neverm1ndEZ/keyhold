import type { Metadata } from 'next'
import { Receipt } from 'lucide-react'
import { optionalTenant } from '@/lib/auth'
import { portalInvoices, tenancySummary } from '@/lib/repos/portal'
import { date, money, monthLabel } from '@/lib/format'
import { NoTenancy } from '@/components/no-tenancy'
import { EmptyState, PageHeader } from '@/components/page-header'
import { PayRentDialog } from '@/components/pay-rent-dialog'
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

  const outstanding = invoices.filter((i) => i.balance > 0)
  const nextDue = outstanding[outstanding.length - 1]

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Rent"
        subtitle={
          summary && summary.balance > 0
            ? `${money(summary.balance)} outstanding across ${outstanding.length} ${outstanding.length === 1 ? 'month' : 'months'}`
            : 'Fully paid up'
        }
        actions={
          nextDue ? (
            <PayRentDialog
              invoiceId={nextDue.id}
              balance={nextDue.balance}
              period={monthLabel(nextDue.period_month)}
            />
          ) : null
        }
      />

      {invoices.length === 0 ? (
        <EmptyState
          icon={<Receipt className="mx-auto size-8" />}
          title="No rent raised yet"
          hint="Invoices appear here once your manager generates them."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead className="text-right">Rent</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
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
                    <TableCell className="text-right">
                      {i.balance > 0 ? (
                        <PayRentDialog
                          invoiceId={i.id}
                          balance={i.balance}
                          period={monthLabel(i.period_month)}
                        />
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Receipts are recorded against each month. Paying part of a month is
        fine — the balance carries forward.
      </p>
    </div>
  )
}
