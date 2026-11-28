import type { Metadata } from 'next'
import Link from 'next/link'
import { Receipt } from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import { listInvoices, rentSummary } from '@/lib/repos/rent'
import { date, money, monthLabel, moneyShort, number } from '@/lib/format'
import { GenerateInvoicesButton } from '@/components/generate-invoices-button'
import { EmptyState, PageHeader } from '@/components/page-header'
import { RecordPaymentDialog } from '@/components/record-payment-dialog'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export const metadata: Metadata = { title: 'Rent' }

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'partial', label: 'Part paid' },
  { value: 'open', label: 'Open' },
  { value: 'paid', label: 'Paid' },
]

export default async function RentPage(props: PageProps<'/rent'>) {
  const ctx = await requireOrg()
  const sp = await props.searchParams
  const one = (k: string) => {
    const v = sp[k]
    return Array.isArray(v) ? v[0] : v
  }

  const status = one('status') ?? 'all'
  const page = Number(one('page')) || 1
  const q = one('q')

  const [summary, invoices] = await Promise.all([
    rentSummary(ctx),
    listInvoices(ctx, { status, q, page }),
  ])

  const collectionRate = summary.billed_this_month
    ? Math.round((summary.collected_this_month / summary.billed_this_month) * 100)
    : 0

  const buckets = [
    { label: '0–30 days', value: summary.bucket_0_30 },
    { label: '31–60 days', value: summary.bucket_31_60 },
    { label: '61–90 days', value: summary.bucket_61_90 },
    { label: '90+ days', value: summary.bucket_90_plus, bad: true },
  ]
  const bucketTotal = buckets.reduce((a, b) => a + b.value, 0) || 1

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      <PageHeader
        title="Rent"
        subtitle={`${moneyShort(summary.collected_this_month)} collected this month · ${moneyShort(summary.outstanding)} outstanding`}
        actions={<GenerateInvoicesButton />}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Collected this month</p>
          <p className="tnum mt-1 text-2xl font-semibold">
            {moneyShort(summary.collected_this_month)}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, collectionRate)}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {collectionRate}% of {moneyShort(summary.billed_this_month)} billed
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4 sm:col-span-2">
          <p className="text-xs text-muted-foreground">
            Outstanding by age · {moneyShort(summary.outstanding)} total
          </p>
          <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-muted">
            {buckets.map((b) => (
              <div
                key={b.label}
                className={b.bad ? 'bg-destructive' : 'bg-amber-500'}
                style={{ width: `${(b.value / bucketTotal) * 100}%` }}
              />
            ))}
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
            {buckets.map((b) => (
              <div key={b.label}>
                <dt className="text-xs text-muted-foreground">{b.label}</dt>
                <dd
                  className={`tnum text-sm font-medium ${b.bad && b.value > 0 ? 'text-destructive' : ''}`}
                >
                  {moneyShort(b.value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.value}
            href={t.value === 'all' ? '/rent' : `/rent?status=${t.value}`}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              status === t.value
                ? 'border-primary bg-primary/10 font-medium text-primary'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {invoices.items.length === 0 ? (
        <EmptyState
          icon={<Receipt className="mx-auto size-8" />}
          title="Nothing here"
          hint="No invoices match this filter."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.items.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>
                      <p className="font-medium">{i.tenant}</p>
                      <p className="text-xs text-muted-foreground">
                        {i.property} · {i.unit}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {monthLabel(i.period_month)}
                    </TableCell>
                    <TableCell>
                      <p className="text-sm">{date(i.due_date)}</p>
                      {i.days_late > 0 && i.status !== 'paid' ? (
                        <p className="text-xs text-destructive">
                          {i.days_late}d late
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="tnum text-right text-sm">
                      {money(i.amount_due)}
                    </TableCell>
                    <TableCell className="tnum text-right text-sm font-medium">
                      {i.balance > 0 ? money(i.balance) : '—'}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={i.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      {i.balance > 0 ? (
                        <RecordPaymentDialog
                          invoiceId={i.id}
                          tenant={i.tenant}
                          balance={i.balance}
                        />
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {invoices.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t px-4 py-3">
              <p className="text-sm text-muted-foreground">
                {number(invoices.total)} invoices · page {invoices.page} of{' '}
                {invoices.totalPages}
              </p>
              <div className="flex gap-2">
                {invoices.page > 1 ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      href={`/rent?status=${status}&page=${invoices.page - 1}`}
                    >
                      Previous
                    </Link>
                  </Button>
                ) : null}
                {invoices.page < invoices.totalPages ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      href={`/rent?status=${status}&page=${invoices.page + 1}`}
                    >
                      Next
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
