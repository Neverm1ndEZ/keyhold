import Link from 'next/link'
import { KeyRound } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Brand({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn('inline-flex items-center gap-2 font-semibold', className)}
    >
      <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
        <KeyRound className="size-3.5" />
      </span>
      Keyhold
    </Link>
  )
}
