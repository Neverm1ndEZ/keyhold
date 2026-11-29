import type { Metadata } from 'next'
import Link from 'next/link'
import { AlertTriangle, CalendarDays, Home, Mail, MapPin, Wrench } from 'lucide-react'
import { optionalTenant } from '@/lib/auth'
import { tenancySummary } from '@/lib/repos/portal'
import { area, date, money, monthLabel, relativeDays } from '@/lib/format'
import { NoTenancy } from '@/components/no-tenancy'
import { PayRentDialog } from '@/components/pay-rent-dialog'
import { EmptyState } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'My tenancy' }

export default async function PortalHome() {
  const ctx = await optionalTenant()
  if (!ctx) return <NoTenancy />

  const t = await tenancySummary(ctx)

  if (!t) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <EmptyState
          icon={<Home className="mx-auto size-8" />}
          title="No tenancy on this account"
          hint="If you have just signed a lease, your manager needs to link your email to it."
        />
      </div>
    )
  }

  const overdue = t.balance > 0 && t.next_due_date && new Date(t.next_due_date) < new Date()

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          Hello, {t.tenant_name.split(' ')[0]}
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="size-3.5" />
          {t.property} · Unit {t.unit}, {t.locality}, {t.city}
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className={`rounded-xl border p-5 ${
            overdue ? 'border-destructive/30 bg-destructive/5' : 'bg-card'
          }`}
        >
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {overdue ? <AlertTriangle className="size-3.5 text-destructive" /> : null}
            {t.balance > 0 ? 'Amount due' : 'Balance'}
          </p>
          <p className={`tnum mt-1 text-3xl font-semibold ${overdue ? 'text-destructive' : ''}`}>
            {money(t.balance)}
          </p>
          {t.next_due_date ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Next payment {relativeDays(t.next_due_date)} · {date(t.next_due_date)}
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">You are all paid up.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {t.balance > 0 && t.next_invoice_id ? (
              <PayRentDialog
                invoiceId={t.next_invoice_id}
                balance={t.next_due_amount ?? t.balance}
                period={t.next_due_date ? monthLabel(t.next_due_date) : 'this month'}
              />
            ) : null}
            <Button size="sm" variant="outline" asChild>
              <Link href="/portal/payments">View ledger</Link>
            </Button>
          </div>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">Open repairs</p>
          <p className="tnum mt-1 text-3xl font-semibold">{t.open_requests}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t.open_requests === 0
              ? 'Nothing outstanding.'
              : 'Being handled by your manager.'}
          </p>
          <Button size="sm" variant="outline" className="mt-3" asChild>
            <Link href="/portal/maintenance">
              <Wrench className="size-3.5" />
              Report a problem
            </Link>
          </Button>
        </div>
      </div>

      <section className="rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Your lease</h2>
          {t.lease_status ? <StatusBadge status={t.lease_status} /> : null}
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Row label="Monthly rent" value={money(t.rent_amount)} />
          <Row label="Deposit held" value={money(t.deposit_amount)} />
          <Row label="Started" value={date(t.start_date)} />
          <Row
            label="Ends"
            value={t.end_date ? `${date(t.end_date)} · ${relativeDays(t.end_date)}` : '—'}
          />
          <Row label="Rent due on" value={t.rent_due_day ? `Day ${t.rent_due_day}` : '—'} />
          <Row label="Home" value={`${t.bedrooms} BHK · ${area(t.sqft)}`} />
        </dl>
      </section>

      {t.manager_name ? (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="font-medium">Your manager</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.manager_name}</p>
          {t.manager_email ? (
            <a
              href={`mailto:${t.manager_email}`}
              className="mt-2 inline-flex items-center gap-1.5 text-sm hover:underline"
            >
              <Mail className="size-3.5" />
              {t.manager_email}
            </a>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <CalendarDays className="size-3 opacity-0" aria-hidden />
        {label}
      </dt>
      <dd className="tnum mt-0.5 text-sm font-medium">{value}</dd>
    </div>
  )
}
