import type { Metadata } from 'next'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  DoorOpen,
  Receipt,
  TrendingUp,
  Wrench,
} from 'lucide-react'
import { requireOrg } from '@/lib/auth'
import { getActionCenter } from '@/lib/repos/dashboard'
import { date, money, moneyShort, number, relativeDays } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Action center' }

export default async function DashboardPage() {
  const ctx = await requireOrg()
  const data = await getActionCenter(ctx)

  const collectionRate =
    data.billed_this_month > 0
      ? Math.round((data.collected_this_month / data.billed_this_month) * 100)
      : 0

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          What needs your attention
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {data.units_total} units · {data.active_leases} active leases ·{' '}
          {moneyShort(data.mrr)} monthly rent roll
        </p>
      </header>

      {/* headline numbers */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Occupancy"
          value={`${data.occupancy_pct}%`}
          sub={`${data.units_occupied} of ${data.units_total} occupied`}
          icon={<TrendingUp className="size-4" />}
        />
        <Stat
          label="Collected this month"
          value={moneyShort(data.collected_this_month)}
          sub={`${collectionRate}% of ${moneyShort(data.billed_this_month)} billed`}
          icon={<Receipt className="size-4" />}
        />
        <Stat
          label="Overdue"
          value={moneyShort(data.overdue_amount)}
          sub={`${data.overdue_count} invoice${data.overdue_count === 1 ? '' : 's'}`}
          tone={data.overdue_count > 0 ? 'bad' : 'good'}
          icon={<AlertTriangle className="size-4" />}
        />
        <Stat
          label="Open work orders"
          value={number(data.open_work_orders)}
          sub={`${data.urgent_work_orders} urgent`}
          tone={data.urgent_work_orders > 0 ? 'warn' : 'good'}
          icon={<Wrench className="size-4" />}
        />
      </div>

      {/* the actual worklists */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Rent overdue"
          count={data.overdue_count}
          tone="bad"
          href="/rent?status=overdue"
          icon={<AlertTriangle className="size-4" />}
          empty="Nothing overdue. Enjoy it."
        >
          {data.overdue.map((r) => (
            <Row
              key={r.id}
              href={`/rent?q=${encodeURIComponent(r.tenant)}`}
              primary={r.tenant}
              secondary={`${r.property} · ${r.unit}`}
              value={money(r.amount)}
              meta={`${r.days_late}d late`}
              metaTone="bad"
            />
          ))}
        </Panel>

        <Panel
          title="Due this week"
          count={data.due_soon.length}
          href="/rent"
          icon={<CalendarClock className="size-4" />}
          empty="Nothing due in the next seven days."
        >
          {data.due_soon.map((r) => (
            <Row
              key={r.id}
              href={`/rent?q=${encodeURIComponent(r.tenant)}`}
              primary={r.tenant}
              secondary={`${r.property} · ${r.unit}`}
              value={money(r.amount)}
              meta={relativeDays(r.due_date)}
            />
          ))}
        </Panel>

        <Panel
          title="Leases expiring"
          count={data.expiring.length}
          href="/leases?filter=expiring"
          icon={<CalendarClock className="size-4" />}
          empty="No renewals coming up in the next 60 days."
        >
          {data.expiring.map((r) => (
            <Row
              key={r.id}
              href={`/leases/${r.id}`}
              primary={r.tenant}
              secondary={`${r.property} · ${r.unit}`}
              value={money(r.rent)}
              meta={relativeDays(r.end_date)}
              metaTone="warn"
            />
          ))}
        </Panel>

        <Panel
          title="Urgent maintenance"
          count={data.urgent_work_orders}
          tone={data.urgent_work_orders ? 'warn' : undefined}
          href="/maintenance?priority=urgent"
          icon={<Wrench className="size-4" />}
          empty="No urgent work orders open."
        >
          {data.urgent.map((r) => (
            <Row
              key={r.id}
              href={`/maintenance/${r.id}`}
              primary={r.title}
              secondary={`${r.property} · ${r.unit}`}
              badge={
                <Badge
                  variant={r.priority === 'emergency' ? 'destructive' : 'secondary'}
                  className="capitalize"
                >
                  {r.priority}
                </Badge>
              }
              meta={relativeDays(r.opened_at)}
            />
          ))}
        </Panel>

        <Panel
          title="Vacant units"
          count={data.units_vacant}
          href="/properties?status=vacant"
          icon={<DoorOpen className="size-4" />}
          empty="Everything is let."
          className="lg:col-span-2"
        >
          {data.vacant.map((r) => (
            <Row
              key={r.id}
              href={`/properties?unit=${r.id}`}
              primary={`${r.property} · ${r.unit}`}
              secondary={`${r.bedrooms} BHK`}
              value={money(r.market_rent)}
              badge={
                r.listed ? (
                  <Badge variant="outline" className="gap-1 text-emerald-600">
                    <CheckCircle2 className="size-3" />
                    Listed
                  </Badge>
                ) : (
                  <Badge variant="secondary">Not listed</Badge>
                )
              }
            />
          ))}
        </Panel>
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  sub,
  icon,
  tone,
}: {
  label: string
  value: string
  sub: string
  icon: React.ReactNode
  tone?: 'good' | 'warn' | 'bad'
}) {
  const colour =
    tone === 'bad'
      ? 'text-destructive'
      : tone === 'warn'
        ? 'text-amber-600'
        : undefined
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className={`tnum mt-1.5 text-2xl font-semibold ${colour ?? ''}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
    </div>
  )
}

function Panel({
  title,
  count,
  href,
  icon,
  empty,
  tone,
  className,
  children,
}: {
  title: string
  count: number
  href: string
  icon: React.ReactNode
  empty: string
  tone?: 'warn' | 'bad'
  className?: string
  children: React.ReactNode
}) {
  const hasRows = Array.isArray(children) ? children.length > 0 : !!children
  return (
    <section className={`rounded-xl border bg-card ${className ?? ''}`}>
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <span
          className={
            tone === 'bad'
              ? 'text-destructive'
              : tone === 'warn'
                ? 'text-amber-600'
                : 'text-muted-foreground'
          }
        >
          {icon}
        </span>
        <h2 className="text-sm font-medium">{title}</h2>
        {count > 0 ? (
          <span className="tnum rounded-full bg-muted px-1.5 py-0.5 text-xs font-medium">
            {count}
          </span>
        ) : null}
        <Button variant="ghost" size="sm" className="ml-auto h-7 text-xs" asChild>
          <Link href={href}>
            View all
            <ArrowRight className="size-3" />
          </Link>
        </Button>
      </header>

      {hasRows ? (
        <ul className="divide-y">{children}</ul>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      )}
    </section>
  )
}

function Row({
  href,
  primary,
  secondary,
  value,
  meta,
  metaTone,
  badge,
}: {
  href: string
  primary: string
  secondary: string
  value?: string
  meta?: string
  metaTone?: 'warn' | 'bad'
  badge?: React.ReactNode
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/50"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{primary}</p>
          <p className="truncate text-xs text-muted-foreground">{secondary}</p>
        </div>
        {badge}
        <div className="shrink-0 text-right">
          {value ? <p className="tnum text-sm font-medium">{value}</p> : null}
          {meta ? (
            <p
              className={`text-xs ${
                metaTone === 'bad'
                  ? 'text-destructive'
                  : metaTone === 'warn'
                    ? 'text-amber-600'
                    : 'text-muted-foreground'
              }`}
            >
              {meta}
            </p>
          ) : null}
        </div>
      </Link>
    </li>
  )
}
