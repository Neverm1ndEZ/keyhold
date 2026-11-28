'use client'

import { useActionState, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileText,
  Fingerprint,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import {
  confirmOtp,
  removeVerification,
  submitVerification,
  type VerifyState,
} from '@/lib/actions/verification'
import type { VerificationRecord } from '@/lib/repos/verifications'
import { date, label, maskDocument } from '@/lib/format'
import type { TrustLevel, VerificationKind } from '@/lib/types'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'

const ID_DOCS = [
  {
    kind: 'aadhaar' as const,
    name: 'Aadhaar',
    icon: Fingerprint,
    placeholder: '1234 5678 9012',
    help: 'We check the UIDAI Verhoeff checksum, then send a one-time code.',
  },
  {
    kind: 'pan' as const,
    name: 'PAN',
    icon: CreditCard,
    placeholder: 'ABCPE1234F',
    help: 'Verified instantly from the PAN format and holder type.',
  },
  {
    kind: 'dl' as const,
    name: 'Driving licence',
    icon: FileText,
    placeholder: 'KA01 2020 0001234',
    help: 'State code, RTO code and issue year are checked.',
  },
]

export function KycWizard({
  trust,
  records,
}: {
  trust: TrustLevel
  records: VerificationRecord[]
}) {
  const byKind = new Map(records.map((r) => [r.kind, r]))
  const hasId = ID_DOCS.some((d) => byKind.get(d.kind)?.status === 'verified')
  const hasPapers = byKind.get('property_papers')?.status === 'verified'

  return (
    <div className="space-y-6">
      <TrustProgress trust={trust} hasId={hasId} hasPapers={hasPapers} />

      <section className="rounded-xl border bg-card p-5">
        <header className="mb-4">
          <h2 className="font-medium">Step 1 · Prove your identity</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Any one document unlocks contacting owners and sending enquiries.
          </p>
        </header>

        <Tabs defaultValue="aadhaar">
          <TabsList className="mb-4">
            {ID_DOCS.map((d) => (
              <TabsTrigger key={d.kind} value={d.kind} className="gap-1.5">
                <d.icon className="size-3.5" />
                {d.name}
                {byKind.get(d.kind)?.status === 'verified' ? (
                  <CheckCircle2 className="size-3.5 text-emerald-600" />
                ) : null}
              </TabsTrigger>
            ))}
          </TabsList>

          {ID_DOCS.map((d) => (
            <TabsContent key={d.kind} value={d.kind}>
              <DocumentForm
                kind={d.kind}
                name={d.name}
                placeholder={d.placeholder}
                help={d.help}
                record={byKind.get(d.kind)}
              />
            </TabsContent>
          ))}
        </Tabs>
      </section>

      <section className="rounded-xl border bg-card p-5">
        <header className="mb-4">
          <h2 className="font-medium">Step 2 · Property papers</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Only needed if you want to <strong>list</strong> a property. Buyers
            and renters can skip this.
          </p>
        </header>

        {!hasId ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            Complete step 1 first.
          </p>
        ) : (
          <DocumentForm
            kind="property_papers"
            name="Property papers"
            placeholder="KA/BLR/2019/0045123"
            help="Registration, khata or sale-deed number. Checked against the sub-registrar record."
            record={byKind.get('property_papers')}
            withPropertyRef
          />
        )}
      </section>

      <p className="text-center text-xs text-muted-foreground">
        This is a demo. No real KYC provider is contacted, and full document
        numbers are never stored — only the last four digits and a one-way hash.
      </p>
    </div>
  )
}

function TrustProgress({
  trust,
  hasId,
  hasPapers,
}: {
  trust: TrustLevel
  hasId: boolean
  hasPapers: boolean
}) {
  const steps = [
    { done: true, label: 'Account created' },
    { done: hasId, label: 'Identity verified' },
    { done: hasPapers, label: 'Can publish listings' },
  ]
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center gap-2">
        <ShieldCheck
          className={
            trust === 'unverified'
              ? 'size-5 text-muted-foreground'
              : 'size-5 text-emerald-600'
          }
        />
        <p className="font-medium">{label(trust)}</p>
        <Badge variant={trust === 'unverified' ? 'outline' : 'secondary'} className="ml-auto">
          {trust === 'seller_verified'
            ? 'Full access'
            : trust === 'id_verified'
              ? 'Can enquire'
              : 'Browse only'}
        </Badge>
      </div>

      <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2 text-sm">
            <span
              className={`grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-medium ${
                s.done
                  ? 'bg-emerald-600 text-white'
                  : 'border bg-muted text-muted-foreground'
              }`}
            >
              {s.done ? <CheckCircle2 className="size-3" /> : i + 1}
            </span>
            <span className={s.done ? '' : 'text-muted-foreground'}>{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function DocumentForm({
  kind,
  name,
  placeholder,
  help,
  record,
  withPropertyRef,
}: {
  kind: VerificationKind
  name: string
  placeholder: string
  help: string
  record?: VerificationRecord
  withPropertyRef?: boolean
}) {
  const [state, action, pending] = useActionState<VerifyState, FormData>(
    submitVerification,
    null,
  )
  const [otpState, otpAction, otpPending] = useActionState<VerifyState, FormData>(
    confirmOtp,
    null,
  )
  const [removing, setRemoving] = useState(false)

  const settled = otpState ?? state
  const awaitingOtp = state?.pending && !otpState?.verified && !otpState?.rejected

  if (record?.status === 'verified' && !settled) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-emerald-600/30 bg-emerald-600/5 px-4 py-3">
        <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
        <div className="min-w-0">
          <p className="text-sm font-medium">{name} verified</p>
          <p className="text-sm text-muted-foreground">
            {maskDocument(kind, record.last4)} · {date(record.reviewed_at)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          disabled={removing}
          onClick={async () => {
            setRemoving(true)
            await removeVerification(record.id)
            setRemoving(false)
          }}
        >
          {removing ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
          Remove
        </Button>
      </div>
    )
  }

  if (settled?.verified) {
    return (
      <Alert className="border-emerald-600/30 bg-emerald-600/5">
        <CheckCircle2 className="size-4 text-emerald-600" />
        <AlertTitle>{name} verified</AlertTitle>
        <AlertDescription>
          {kind === 'property_papers'
            ? 'You can now publish listings.'
            : 'You can now contact owners and send enquiries.'}
        </AlertDescription>
      </Alert>
    )
  }

  if (awaitingOtp) {
    return (
      <form action={otpAction} className="space-y-3">
        <input type="hidden" name="id" value={state!.pending!.id} />
        <Alert>
          <AlertTitle>Enter the code sent to your registered mobile</AlertTitle>
          <AlertDescription>
            Demo mode — your code is{' '}
            <span className="font-mono font-semibold tracking-wider text-foreground">
              {state!.pending!.otp}
            </span>
          </AlertDescription>
        </Alert>
        <div className="space-y-2">
          <Label htmlFor={`${kind}-otp`}>One-time code</Label>
          <Input
            id={`${kind}-otp`}
            name="code"
            inputMode="numeric"
            maxLength={6}
            placeholder="______"
            className="font-mono tracking-[0.4em]"
            required
          />
        </div>
        {otpState?.error ? (
          <p className="text-sm text-destructive">{otpState.error}</p>
        ) : null}
        <Button type="submit" disabled={otpPending}>
          {otpPending ? <Loader2 className="size-4 animate-spin" /> : null}
          Verify code
        </Button>
      </form>
    )
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="kind" value={kind} />

      {settled?.rejected ? (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Verification failed</AlertTitle>
          <AlertDescription>{settled.rejected}</AlertDescription>
        </Alert>
      ) : record?.status === 'rejected' ? (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Previous attempt was rejected</AlertTitle>
          <AlertDescription>{record.reject_reason}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`${kind}-number`}>{name} number</Label>
        <Input
          id={`${kind}-number`}
          name="number"
          placeholder={placeholder}
          autoComplete="off"
          required
        />
        <p className="text-xs text-muted-foreground">{help}</p>
      </div>

      {withPropertyRef ? (
        <div className="space-y-2">
          <Label htmlFor="propertyRef">Property address or reference</Label>
          <Input
            id="propertyRef"
            name="propertyRef"
            placeholder="Flat 302, Brigade Meadows, Kanakapura Road"
          />
        </div>
      ) : null}

      {settled?.error ? (
        <p className="text-sm text-destructive">{settled.error}</p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        {kind === 'aadhaar' ? 'Send one-time code' : `Verify ${name}`}
      </Button>
    </form>
  )
}
