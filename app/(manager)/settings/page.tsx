import type { Metadata } from 'next'
import Link from 'next/link'
import { Crown, ShieldCheck, UserPlus } from 'lucide-react'
import { requireOrg, userOrgs } from '@/lib/auth'
import { sql } from '@/lib/db'
import { date, initials, label } from '@/lib/format'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Settings' }

export default async function SettingsPage() {
  const ctx = await requireOrg()
  const orgs = await userOrgs(ctx.userId)
  const active = orgs.find((o) => o.id === ctx.orgId)

  const members = (await sql`
    SELECT u.id, u.full_name, u.email, u.trust_level, m.role, m.created_at
    FROM org_members m
    JOIN users u ON u.id = m.user_id
    WHERE m.org_id = ${ctx.orgId}
    ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END, u.full_name
  `) as {
    id: string
    full_name: string
    email: string
    trust_level: string
    role: string
    created_at: string
  }[]

  const [stats] = (await sql`
    SELECT
      (SELECT count(*) FROM properties WHERE org_id = ${ctx.orgId})::int AS properties,
      (SELECT count(*) FROM units      WHERE org_id = ${ctx.orgId})::int AS units,
      (SELECT count(*) FROM tenants    WHERE org_id = ${ctx.orgId})::int AS tenants,
      (SELECT count(*) FROM listings   WHERE org_id = ${ctx.orgId}
        AND status = 'published')::int AS listings
  `) as {
    properties: number
    units: number
    tenants: number
    listings: number
  }[]

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6">
      <PageHeader title="Settings" subtitle={active?.name} />

      <section className="mb-5 rounded-xl border bg-card p-5">
        <h2 className="font-medium">Workspace</h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Properties" value={stats.properties} />
          <Stat label="Units" value={stats.units} />
          <Stat label="Tenants" value={stats.tenants} />
          <Stat label="Live listings" value={stats.listings} />
        </dl>
        <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">
          Every record above is scoped to this workspace. Other landlords on
          Keyhold share the same database and cannot see any of it — isolation
          is enforced in the data layer, not by the interface.
        </p>
      </section>

      <section className="mb-5 rounded-xl border bg-card">
        <header className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h2 className="font-medium">Team</h2>
            <p className="text-sm text-muted-foreground">
              {members.length} {members.length === 1 ? 'person' : 'people'} with access
            </p>
          </div>
          {ctx.role === 'owner' ? (
            <Button size="sm" variant="outline" disabled>
              <UserPlus className="size-3.5" />
              Invite
            </Button>
          ) : null}
        </header>

        <ul className="divide-y">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium">
                {initials(m.full_name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.full_name}</p>
                <p className="truncate text-xs text-muted-foreground">{m.email}</p>
              </div>
              {m.trust_level !== 'unverified' ? (
                <ShieldCheck className="size-4 text-emerald-600" aria-label="Verified" />
              ) : null}
              <Badge variant={m.role === 'owner' ? 'default' : 'secondary'} className="gap-1">
                {m.role === 'owner' ? <Crown className="size-3" /> : null}
                {label(m.role)}
              </Badge>
            </li>
          ))}
        </ul>

        <p className="border-t px-5 py-3 text-xs text-muted-foreground">
          Managers can run day-to-day operations. Only an owner can change
          workspace settings or invite people — enforced server-side, so hiding
          this button is not what stops them.
        </p>
      </section>

      {orgs.length > 1 ? (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="font-medium">Your workspaces</h2>
          <ul className="mt-3 space-y-2">
            {orgs.map((o) => (
              <li key={o.id} className="flex items-center gap-2 text-sm">
                <span className={o.id === ctx.orgId ? 'font-medium' : ''}>
                  {o.name}
                </span>
                <Badge variant="outline">{label(o.role)}</Badge>
                {o.id === ctx.orgId ? (
                  <span className="text-xs text-muted-foreground">current</span>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Switch between them from the sidebar.
          </p>
        </section>
      ) : null}

      <p className="mt-5 text-center text-sm text-muted-foreground">
        Need the resident view?{' '}
        <Link href="/portal" className="underline underline-offset-4">
          Open the portal
        </Link>
      </p>
    </div>
  )
}

function Stat({ label: text, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{text}</dt>
      <dd className="tnum mt-0.5 text-xl font-semibold">{value}</dd>
    </div>
  )
}
