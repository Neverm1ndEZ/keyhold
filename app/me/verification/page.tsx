import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth'
import { myTrust, myVerifications } from '@/lib/repos/verifications'
import { KycWizard } from '@/components/kyc-wizard'

export const metadata: Metadata = { title: 'Verification' }

export default async function VerificationPage() {
  const user = await requireUser()
  const [trust, records] = await Promise.all([
    myTrust(user.userId),
    myVerifications(user.userId),
  ])

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Verification</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Verified people get replies. Owners only hear from buyers who have
          proven who they are, and buyers only see listings from owners who
          have done the same.
        </p>
      </header>

      <KycWizard trust={trust} records={records} />
    </div>
  )
}
