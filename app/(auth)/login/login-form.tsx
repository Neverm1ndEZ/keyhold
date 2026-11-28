'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { login, type ActionState } from '@/lib/actions/auth'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * Demo accounts, one click each.
 *
 * These only prefill the form — there is no bypass endpoint, so the real login
 * path is exercised every time. The unverified buyer is deliberately included:
 * it is the only way to see the verification gates actually bite.
 */
const DEMO = [
  { label: 'Landlord', hint: 'full portfolio', email: 'landlord@keyhold.in' },
  { label: 'Manager', hint: 'staff access', email: 'manager@keyhold.in' },
  { label: 'Tenant', hint: 'resident portal', email: 'tenant@keyhold.in' },
  { label: 'Seller', hint: 'can publish', email: 'seller@keyhold.in' },
  { label: 'Buyer', hint: 'verified', email: 'buyer@keyhold.in' },
  { label: 'Buyer', hint: 'not verified', email: 'new@keyhold.in' },
]

export function LoginForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    login,
    null,
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
        <p className="text-sm text-muted-foreground">
          Sign in to manage your properties or track your rental.
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        {state?.error ? (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!state?.fieldErrors?.email}
            required
          />
          {state?.fieldErrors?.email ? (
            <p className="text-sm text-destructive">{state.fieldErrors.email[0]}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!state?.fieldErrors?.password}
            required
          />
          {state?.fieldErrors?.password ? (
            <p className="text-sm text-destructive">
              {state.fieldErrors.password[0]}
            </p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          Sign in
        </Button>
      </form>

      <div className="rounded-lg border bg-muted/40 p-3">
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          Try a demo account — password fills in too
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {DEMO.map((d) => (
            <button
              key={d.email}
              type="button"
              onClick={() => {
                setEmail(d.email)
                setPassword('demo1234')
              }}
              className="rounded-md border bg-background px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent"
            >
              <span className="font-medium">{d.label}</span>
              <span className="block text-muted-foreground">{d.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="text-center text-sm text-muted-foreground">
        New here?{' '}
        <Link href="/signup" className="font-medium text-foreground underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </div>
  )
}
