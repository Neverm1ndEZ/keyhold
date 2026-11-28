import { Badge } from '@/components/ui/badge'
import { label } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * One place that decides what each status looks like.
 *
 * Status colour is the fastest thing a manager reads on a dense table, so it
 * has to mean the same thing on every screen — "overdue" must never be amber
 * here and red two pages over.
 */
const TONES: Record<string, string> = {
  // money
  paid: 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 border-emerald-600/20',
  partial: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  open: 'bg-muted text-muted-foreground',
  overdue: 'bg-destructive/10 text-destructive border-destructive/20',
  // leases
  active: 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 border-emerald-600/20',
  upcoming: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  ended: 'bg-muted text-muted-foreground',
  terminated: 'bg-destructive/10 text-destructive border-destructive/20',
  // units
  occupied: 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 border-emerald-600/20',
  vacant: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  notice: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  renovation: 'bg-muted text-muted-foreground',
  // maintenance
  assigned: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  in_progress: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  resolved: 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 border-emerald-600/20',
  // priority
  emergency: 'bg-destructive/10 text-destructive border-destructive/20',
  high: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  medium: 'bg-muted text-muted-foreground',
  low: 'bg-muted text-muted-foreground',
  // listings
  published: 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 border-emerald-600/20',
  draft: 'bg-muted text-muted-foreground',
  under_offer: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  closed: 'bg-muted text-muted-foreground',
}

export function StatusBadge({
  status,
  className,
}: {
  status: string
  className?: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn('font-medium', TONES[status] ?? 'bg-muted', className)}
    >
      {label(status)}
    </Badge>
  )
}
