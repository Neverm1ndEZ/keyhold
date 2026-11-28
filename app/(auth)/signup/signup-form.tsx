'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import { signup, type ActionState } from '@/lib/actions/auth'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

function Field({
  id,
  label,
  errors,
  children,
}: {
  id: string
  label: string
  errors?: string[]
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {errors?.length ? (
        <p className="text-sm text-destructive">{errors[0]}</p>
      ) : null}
    </div>
  )
}

export function SignupForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    signup,
    null,
  )
  const errs = state?.fieldErrors ?? {}

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          Create your account
        </h1>
        <p className="text-sm text-muted-foreground">
          One account to search listings, sell a property, or manage a portfolio.
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        {state?.error ? (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        ) : null}

        <Field id="fullName" label="Full name" errors={errs.fullName}>
          <Input
            id="fullName"
            name="fullName"
            autoComplete="name"
            placeholder="Rajesh Sharma"
            aria-invalid={!!errs.fullName}
            required
          />
        </Field>

        <Field id="email" label="Email" errors={errs.email}>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.in"
            aria-invalid={!!errs.email}
            required
          />
        </Field>

        <Field id="phone" label="Mobile (optional)" errors={errs.phone}>
          <Input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="numeric"
            placeholder="98765 43210"
            aria-invalid={!!errs.phone}
          />
        </Field>

        <Field id="password" label="Password" errors={errs.password}>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!errs.password}
            required
          />
          <p className="text-xs text-muted-foreground">
            At least 10 characters. A phrase you&apos;ll remember beats a short
            password with symbols in it.
          </p>
        </Field>

        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          Create account
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </div>
  )
}
