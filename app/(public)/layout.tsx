import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import { Brand } from '@/components/brand'

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6">
          <Brand className="text-foreground" />
          <p className="sm:ml-4">
            Property management and verified listings, built for India.
          </p>
          <nav className="flex gap-4 sm:ml-auto">
            <Link href="/listings?kind=rent" className="hover:text-foreground">Rent</Link>
            <Link href="/listings?kind=sale" className="hover:text-foreground">Buy</Link>
            <Link href="/sell" className="hover:text-foreground">Sell</Link>
          </nav>
        </div>
      </footer>
    </>
  )
}
