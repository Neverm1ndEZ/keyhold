import Link from 'next/link'
import { MapPinOff } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
      <MapPinOff className="size-8 text-muted-foreground" />
      <h1 className="mt-4 text-xl font-semibold">We could not find that</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The page or property you are after has moved, sold, or never existed.
      </p>
      <div className="mt-5 flex gap-2">
        <Button variant="outline" size="sm" asChild>
          <Link href="/">Home</Link>
        </Button>
        <Button size="sm" asChild>
          <Link href="/listings">Browse listings</Link>
        </Button>
      </div>
    </div>
  )
}
