'use client'

import { useActionState, useEffect, useRef } from 'react'
import { CheckCircle2, Loader2, Send, UserCheck } from 'lucide-react'
import { toast } from 'sonner'
import {
  addComment,
  assignVendor,
  setStatus,
  type MaintState,
} from '@/lib/actions/maintenance'
import type { CommentRow, VendorRow } from '@/lib/repos/maintenance'
import { initials, label } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label as FieldLabel } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'

export function AssignVendor({
  requestId,
  vendors,
  currentVendorId,
}: {
  requestId: string
  vendors: VendorRow[]
  currentVendorId: string | null
}) {
  const [state, action, pending] = useActionState<MaintState, FormData>(
    assignVendor,
    null,
  )
  useEffect(() => {
    if (state?.ok) toast.success(state.ok)
    if (state?.error) toast.error(state.error)
  }, [state])

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={requestId} />
      <FieldLabel htmlFor="vendorId" className="text-xs text-muted-foreground">
        Assign a vendor
      </FieldLabel>
      <Select name="vendorId" defaultValue={currentVendorId ?? undefined}>
        <SelectTrigger id="vendorId" className="w-full">
          <SelectValue placeholder="Choose a contractor" />
        </SelectTrigger>
        <SelectContent>
          {vendors.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.name} · {label(v.trade)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button type="submit" size="sm" variant="outline" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <UserCheck className="size-3.5" />}
        {currentVendorId ? 'Reassign' : 'Assign'}
      </Button>
    </form>
  )
}

export function StatusControls({
  requestId,
  status,
}: {
  requestId: string
  status: string
}) {
  const [state, action, pending] = useActionState<MaintState, FormData>(
    setStatus,
    null,
  )
  useEffect(() => {
    if (state?.ok) toast.success(state.ok)
    if (state?.error) toast.error(state.error)
  }, [state])

  if (status === 'resolved') {
    return (
      <form action={action}>
        <input type="hidden" name="id" value={requestId} />
        <input type="hidden" name="status" value="in_progress" />
        <Button type="submit" size="sm" variant="ghost" className="w-full" disabled={pending}>
          Reopen
        </Button>
      </form>
    )
  }

  return (
    <div className="space-y-2">
      {status !== 'in_progress' ? (
        <form action={action}>
          <input type="hidden" name="id" value={requestId} />
          <input type="hidden" name="status" value="in_progress" />
          <Button type="submit" size="sm" variant="outline" className="w-full" disabled={pending}>
            Mark in progress
          </Button>
        </form>
      ) : null}

      <form action={action} className="space-y-2 rounded-lg border p-3">
        <input type="hidden" name="id" value={requestId} />
        <input type="hidden" name="status" value="resolved" />
        <FieldLabel htmlFor="cost" className="text-xs text-muted-foreground">
          Final cost (optional)
        </FieldLabel>
        <Input id="cost" name="cost" type="number" min="0" placeholder="2500" />
        <Button type="submit" size="sm" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
          Resolve
        </Button>
      </form>
    </div>
  )
}

/**
 * The comment thread.
 *
 * This is what makes maintenance a workflow rather than a status dropdown —
 * the tenant reports a leak, the manager asks which room, the vendor notes a
 * part is needed. Without it the feature is a to-do list in a costume.
 */
export function CommentThread({
  requestId,
  comments,
  as,
}: {
  requestId: string
  comments: CommentRow[]
  as?: 'tenant'
}) {
  const [state, action, pending] = useActionState<MaintState, FormData>(
    addComment,
    null,
  )
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
    if (state?.error) toast.error(state.error)
  }, [state])

  return (
    <div className="space-y-4">
      {comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No messages yet. Add a note so everyone knows what is happening.
        </p>
      ) : (
        <ul className="space-y-3">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium">
                {c.author ? initials(c.author) : '?'}
              </span>
              <div className="min-w-0 flex-1 rounded-lg border bg-card px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  {c.author ?? 'Removed user'} ·{' '}
                  {new Date(c.created_at).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
                <p className="mt-1 text-sm whitespace-pre-line">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form ref={formRef} action={action} className="space-y-2">
        <input type="hidden" name="id" value={requestId} />
        {as ? <input type="hidden" name="as" value={as} /> : null}
        <Textarea
          name="body"
          rows={2}
          required
          placeholder="Add a note…"
          aria-label="Add a comment"
        />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
          Post
        </Button>
      </form>
    </div>
  )
}
