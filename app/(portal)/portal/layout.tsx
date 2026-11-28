import Link from 'next/link'
import { CreditCard, Home, Wrench } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'

const TABS = [
  { href: '/portal', label: 'Overview', icon: Home },
  { href: '/portal/payments', label: 'Rent', icon: CreditCard },
  { href: '/portal/maintenance', label: 'Repairs', icon: Wrench },
]

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <SiteHeader />
      <div className="border-b">
        <nav className="mx-auto flex max-w-3xl gap-1 px-4 sm:px-6">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="flex items-center gap-1.5 border-b-2 border-transparent px-3 py-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <t.icon className="size-4" />
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      <main className="flex-1">{children}</main>
    </>
  )
}
