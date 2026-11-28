import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { logout } from '@/lib/actions/auth'
import { requireOrg, userOrgs } from '@/lib/auth'
import { sql } from '@/lib/db'
import { initials } from '@/lib/format'
import { Brand } from '@/components/brand'
import { ManagerNav, OrgSwitcher } from '@/components/manager-nav'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'

export default async function ManagerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const ctx = await requireOrg()
  const orgs = await userOrgs(ctx.userId)

  // Badge counts live in the nav so the work you are behind on is visible from
  // every screen, not only the dashboard.
  const [counts] = (await sql`
    SELECT
      (SELECT count(*) FROM invoices
        WHERE org_id = ${ctx.orgId} AND status = 'overdue')::int AS rent,
      (SELECT count(*) FROM maintenance_requests
        WHERE org_id = ${ctx.orgId} AND status <> 'resolved'
          AND priority IN ('high','emergency'))::int AS maintenance
  `) as { rent: number; maintenance: number }[]

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 flex-col gap-4 border-r p-4 lg:flex">
        <Brand />
        <OrgSwitcher orgs={orgs} activeId={ctx.orgId} />
        <ManagerNav
          counts={{ '/rent': counts.rent, '/maintenance': counts.maintenance }}
        />
        <div className="mt-auto space-y-1">
          <Button variant="ghost" size="sm" className="w-full justify-start" asChild>
            <Link href="/listings">
              <ExternalLink className="size-4" />
              View marketplace
            </Link>
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-3 border-b px-4 sm:px-6">
          <div className="lg:hidden">
            <Brand />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <form action={logout}>
              <Button variant="ghost" size="sm" type="submit">
                Sign out
              </Button>
            </form>
            <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
              {initials(ctx.userId ? orgs.find((o) => o.id === ctx.orgId)?.name ?? 'K' : 'K')}
            </span>
          </div>
        </header>

        <div className="lg:hidden">
          <div className="overflow-x-auto border-b p-2">
            <ManagerNav />
          </div>
        </div>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  )
}
