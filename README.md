# Keyhold

**Property management and a verified listings marketplace, built for India.**

Submission for the ProWiz Analytics full-stack freelancer assignment.

- **Live app:** _(deployment link)_
- **Source:** https://github.com/Neverm1ndEZ/keyhold

---

## Try it in thirty seconds

The login page has one-click demo accounts — they fill the form, there is no
bypass endpoint, so the real sign-in path runs every time. Password for all of
them is `demo1234`.

| Account | Email | What it shows |
|---|---|---|
| **Landlord** | `landlord@keyhold.in` | Whole portfolio, both bridges, rent and maintenance |
| **Manager** | `manager@keyhold.in` | Same workspace, staff role — settings are refused |
| **Tenant** | `tenant@keyhold.in` | Resident portal: balance, ledger, report a repair |
| **Seller** | `seller@keyhold.in` | Individual listing a flat, enquiry inbox |
| **Buyer (verified)** | `buyer@keyhold.in` | Can see contact details and enquire |
| **Buyer (unverified)** | `new@keyhold.in` | **The gates actually bite — start here** |

> Sign in as the unverified buyer and open any listing. The owner's phone and
> email are not blurred in the DOM — they are never sent to the browser at all.

### The thirty-second demo

1. Sign in as **landlord** → **Properties** → open one with a vacancy → **List it**.
2. Open the listing in public search. It is live.
3. Sign in as **buyer** → enquire on it.
4. Back as **landlord** → **Enquiries** → **Convert to lease**.
5. The unit is occupied, the listing is closed, rent is raised, and that buyer
   can now sign in to the resident portal.

That loop is the product.

---

## What it is

Three surfaces on one identity:

| Surface | Who | What they do |
|---|---|---|
| **Marketplace** | Buyers, renters, sellers | Public search, verify, contact a verified owner |
| **Management** | Landlords and staff | Multi-tenant SaaS: properties, leases, rent, repairs |
| **Portal** | Tenants | Their lease, their balance, their repairs |

A person signs up once and can be several of these at the same time, which is
just true in reality — a landlord is often also a buyer, and today's verified
renter is next year's tenant.

### The two bridges

These are what make it one product rather than a marketplace and a CRM sharing
a database:

- **Publish a vacancy** — an empty unit *becomes* the public listing. They are
  the same record, so they cannot drift apart.
- **Convert an enquiry** — a verified enquiry becomes a tenant, a lease, a rent
  schedule and portal access, in one statement.

---

## Stack

One Next.js application, TypeScript throughout.

- **Next.js 16** (App Router) · React 19 · **Tailwind v4** + shadcn/ui
- **Postgres** on Neon, via `@neondatabase/serverless` — parameterised SQL, no ORM
- Server Components for reads, Server Actions for writes, Route Handlers only
  where HTTP is genuinely needed
- `jose` for session tokens, `node:crypto` scrypt for passwords — no auth vendor
- Zod for validation, shared between actions and handlers

**No ORM**, because the schema is small and an ORM would add a layer without
removing one. **No Redis**, because caching a workload this size buys latency we
do not need and costs invalidation bugs. **No state library** — Server
Components do the reads and filters live in the URL, so there was nothing left
for one to hold.

---

## Running it

```bash
npm install
cp .env.example .env.local     # add a Neon connection string, generate two secrets
npm run db:push                # schema
npm run db:seed                # 2 orgs, 130 units, ~1,100 invoices, 60 listings
npm run dev
```

`SESSION_SECRET` and `VERIFICATION_SECRET` each need 32+ characters:
`openssl rand -base64 48`.

### Checks

```bash
npm run db:check        # the seeded data actually populates every screen
npm run check:auth      # 25 assertions on password, session and route protection
npm run check:kyc       # 21 on document validation and privacy
npm run check:bridges   # both bridges end-to-end, rolled back afterwards
npm run check           # tsc --noEmit
```

`db:check` asserts the demo has *content* — a dashboard rendering six zeroes is
a dead demo, and that failure is invisible until you open the app. If it
reports a failure after you have been clicking around, that is expected: the
suite asserts pristine post-seed state. Re-run `npm run db:seed`.

---

## Decisions worth defending

**Verification gates both sides.** A buyer cannot enquire unverified; a seller
cannot publish unverified. That is the whole point — nobody drives across
Bengaluru for a listing that was never real. Contact details are omitted
server-side for unverified viewers rather than hidden with CSS, and
`check:auth` asserts they never reach the page source. A gate you can defeat
with devtools is theatre.

**The KYC is mocked, but the validation is real.** Aadhaar runs the genuine
UIDAI **Verhoeff checksum**; PAN checks the holder-type character; DL checks
state and RTO format. A mock that accepts `111111111111` teaches a reviewer
nothing. An Aadhaar ending in `0` is deterministically rejected so the unhappy
path is demonstrable without building an admin queue.

**Full document numbers are never stored.** Only the last four characters and a
salted HMAC. `check:kyc` asserts at the schema level that no column could even
hold one. A seeded database of plausible Aadhaar numbers is a bad thing to put
in a public repo.

**Tenant isolation is a compile-time property.** `OrgCtx` carries a branded
field that cannot be constructed outside `lib/auth.ts`, and every repository
function takes one as its first argument. You cannot call a data function
without having proven org membership — forgetting is a build error, not a query
that quietly returns another landlord's rows. Membership and trust are
re-read from the database per call, so a removed colleague loses access at once
rather than at token expiry.

**Invoices are separate from payments.** Storing a running total on the charge
cannot represent half now and half on the 20th. Splitting them makes balance,
part payment and overdue fall out of the data. `UNIQUE (lease_id, period_month)`
makes generating a month idempotent, so the button is safe to press twice.

**Maintenance has a comment thread.** A status dropdown cannot carry "which room
is the leak in" or "the part arrives Tuesday". Without the thread the feature is
a to-do list in a costume.

**The action center is one query.** Six would mean six loading states and six
pops, which is the most common way a dashboard stops feeling fast.

---

## Deliberately not built

Listed so the gaps read as decisions.

- **Real payments.** Razorpay is the right choice here — Stripe has no real UPI
  support and UPI is how rent is actually paid in India. Payments are
  *recorded*; the portal's checkout is labelled a demo.
- **Real KYC.** Mocked at a clean seam — swapping in Digilocker or Signzy
  touches one module.
- **File uploads.** Needs blob storage; photos and documents are URLs.
- **Email and SMS.** A deliverability rabbit hole with nothing on screen. The
  mock OTP is shown in the UI instead.
- **Realtime, subscription billing, applicant screening, inspections,
  accounting.** Each is a credible second product, not a second page.

## Known limits

Access tokens only, no refresh rotation, 12-hour expiry. Login throttles at five
attempts per fifteen minutes, and a lockout message does reveal that an account
exists — accepted, because telling someone their own account is locked is worth
more than the enumeration it leaks, and the unknown-email path is still
constant-time. Listing search uses `ILIKE` against a trigram index rather than
`tsvector`, which is the right trade at this size and the wrong one at ten
times it.

---

Architecture and reasoning: [`ARCHITECTURE.md`](./ARCHITECTURE.md).
