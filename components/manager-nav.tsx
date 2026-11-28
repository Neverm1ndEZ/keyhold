'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTransition } from 'react'
import {
  Building2,
  Check,
  ChevronsUpDown,
  FileText,
  LayoutDashboard,
  Loader2,
  Receipt,
  Settings,
  Users,
  Wrench,
} from 'lucide-react'
import { switchOrg } from '@/lib/actions/auth'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const NAV = [
  { href: '/dashboard', label: 'Action center', icon: LayoutDashboard },
  { href: '/properties', label: 'Properties', icon: Building2 },
  { href: '/tenants', label: 'Tenants', icon: Users },
  { href: '/leases', label: 'Leases', icon: FileText },
  { href: '/rent', label: 'Rent', icon: Receipt },
  { href: '/maintenance', label: 'Maintenance', icon: Wrench },
  { href: '/vendors', label: 'Vendors', icon: Wrench },
  { href: '/settings', label: 'Settings', icon: Settings },
]

export function ManagerNav({ counts }: { counts?: Record<string, number> }) {
  const pathname = usePathname()

  return (
    <nav className="space-y-0.5">
      {NAV.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`)
        const count = counts?.[item.href]
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors',
              active
                ? 'bg-primary/10 font-medium text-primary'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <item.icon className="size-4 shrink-0" />
            <span className="truncate">{item.label}</span>
            {count ? (
              <span className="tnum ml-auto rounded-full bg-destructive/10 px-1.5 py-0.5 text-xs font-medium text-destructive">
                {count}
              </span>
            ) : null}
          </Link>
        )
      })}
    </nav>
  )
}

export function OrgSwitcher({
  orgs,
  activeId,
}: {
  orgs: { id: string; name: string; role: string }[]
  activeId: string
}) {
  const [pending, start] = useTransition()
  const active = orgs.find((o) => o.id === activeId)

  if (orgs.length <= 1) {
    return (
      <div className="rounded-lg border px-3 py-2">
        <p className="truncate text-sm font-medium">{active?.name ?? 'Workspace'}</p>
        <p className="text-xs text-muted-foreground capitalize">{active?.role}</p>
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="h-auto w-full justify-start px-3 py-2">
          <div className="min-w-0 flex-1 text-left">
            <p className="truncate text-sm font-medium">{active?.name}</p>
            <p className="text-xs font-normal text-muted-foreground capitalize">
              {active?.role}
            </p>
          </div>
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ChevronsUpDown className="size-4 opacity-50" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Switch workspace</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {orgs.map((o) => (
          <DropdownMenuItem
            key={o.id}
            onSelect={() => start(() => void switchOrg(o.id))}
          >
            <span className="truncate">{o.name}</span>
            {o.id === activeId ? <Check className="ml-auto size-4" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
