import Link from 'next/link'
import { Heart, LayoutDashboard, LogOut, MessageSquare, ShieldCheck, Home } from 'lucide-react'
import { logout } from '@/lib/actions/auth'
import { optionalUser } from '@/lib/auth'
import { sql } from '@/lib/db'
import { initials } from '@/lib/format'
import { Brand } from '@/components/brand'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export async function SiteHeader() {
  const user = await optionalUser()

  // What this person can actually reach, so the menu never offers a dead end.
  let hasOrg = false
  let isTenant = false
  if (user) {
    const [row] = (await sql`
      SELECT
        EXISTS (SELECT 1 FROM org_members WHERE user_id = ${user.userId}) AS has_org,
        EXISTS (SELECT 1 FROM tenants     WHERE user_id = ${user.userId}) AS is_tenant
    `) as { has_org: boolean; is_tenant: boolean }[]
    hasOrg = row.has_org
    isTenant = row.is_tenant
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Brand />

        <nav className="hidden items-center gap-1 text-sm md:flex">
          <Link
            href="/listings?kind=rent"
            className="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Rent
          </Link>
          <Link
            href="/listings?kind=sale"
            className="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Buy
          </Link>
          <Link
            href="/sell"
            className="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            List your property
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2 px-2">
                  <span className="grid size-7 place-items-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
                    {initials(user.name)}
                  </span>
                  <span className="hidden text-sm sm:inline">
                    {user.name.split(' ')[0]}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                {hasOrg ? (
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard">
                      <LayoutDashboard className="size-4" />
                      Manage properties
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                {isTenant ? (
                  <DropdownMenuItem asChild>
                    <Link href="/portal">
                      <Home className="size-4" />
                      My tenancy
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem asChild>
                  <Link href="/me/enquiries">
                    <MessageSquare className="size-4" />
                    My enquiries
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/me/saved">
                    <Heart className="size-4" />
                    Saved
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/me/verification">
                    <ShieldCheck className="size-4" />
                    Verification
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuSeparator />
                <form action={logout}>
                  <button type="submit" className="w-full">
                    <DropdownMenuItem className="cursor-pointer">
                      <LogOut className="size-4" />
                      Sign out
                    </DropdownMenuItem>
                  </button>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/login">Sign in</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/signup">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
