# Keyhold — Architecture

**Full-stack Freelancer Assignment · ProWiz Analytics**
Author: Mihir Suman · Drafted 28 Nov 2026 · Due 29 Nov 2026, 10:00 IST

---

## 1. What we are building

The brief, verbatim:

> Create a web app for property management. Include anything you think would be needed by
> the users of the app. The app should be easy to use and fast, but should have good UI and
> UX. You are free to use your imagination to come up with an end-to-end working app.

The app is **three surfaces on one spine**:

| Surface | Who | What they do |
|---|---|---|
| **Marketplace** | Buyers, renters, sellers | Public listings. Search, verify yourself, contact a verified owner. |
| **Management** | Landlords & their staff | Multi-tenant SaaS. Properties, units, leases, rent, maintenance. |
| **Portal** | Tenants | Their lease, their balance, their repair requests. |

The spine is **one identity carrying one verification record**. A person signs up once and
can be several things at once — which is just true of the real world: a landlord is often
also a buyer, and today's verified renter is next year's tenant.

### The thing that makes it one app, not three

```
         ┌──────────────── MARKETPLACE ────────────────┐
         │  seller lists        buyer searches         │
         │       ↓                    ↓                │
         │   verified owner  ←─ enquiry ─→  verified   │
         │                        ↓          buyer     │
         │                     viewing                 │
         └────────────────────────┬────────────────────┘
                 ↑ publish        │ convert
                 │ vacancy        ↓ to lease
         ┌───────┴──────── MANAGEMENT ─────────────────┐
         │  property → unit → lease → rent → renew     │
         │       ↑                      ↓              │
         │       └──── maintenance ─────┘              │
         └─────────────────────┬───────────────────────┘
                               │ tenant logs in
                         ┌─────┴──────┐
                         │   PORTAL   │
                         └────────────┘
```

Two bridges carry the whole design:

- **Publish vacancy** — a unit sitting empty in a landlord's portfolio becomes a public
  listing in one click. The vacancy and the listing are the same object, so they cannot
  drift apart.
- **Convert enquiry to lease** — a verified enquiry that worked out becomes a tenant, a
  lease and a rent schedule, carrying the person and the unit forward.

Without these two operations this is a marketplace and a CRM sharing a database. With them
it is one product with a complete lifecycle: *listed → enquired → viewed → leased → billed
→ maintained → renewed or re-listed.*

### Locale

Built for **India** — ₹ currency, Aadhaar/PAN/DL identity, pincodes, BHK and sqft,
locality-level search, and deposit conventions that vary by city (10 months in Bengaluru,
2–3 in NCR). The verification features only make sense in this context, so the rest of the
app matches.

---

## 2. The three journeys

Concrete walkthroughs, because this is what gets demoed.

### A · Landlord — multi-tenant SaaS

1. Signs up, creates an organisation — *"Sharma Properties"* — and becomes its owner.
2. Adds properties and units; invites a manager to help run them.
3. A unit falls vacant → **Publish to marketplace** → it is live as a listing.
4. Enquiries arrive — *only from ID-verified people*, so the inbox is not noise.
5. Confirms a viewing, then **converts the enquiry to a lease**. Tenant is onboarded, rent
   schedule starts, unit flips to occupied, listing auto-closes.
6. Bills rent monthly, handles maintenance, renews or re-lists at term end.

### B · Seller — individual, no organisation

1. Signs up. Has no org and does not need one.
2. **KYC:** Aadhaar (mock OTP) + PAN (format-checked) → `id_verified`.
3. Submits property papers for the specific property → listing earns a **Papers verified**
   badge. Unverified sellers can draft a listing but cannot publish it.
4. Lists the flat for sale, with photos, price and locality.
5. Reviews enquiries, answers in a thread, schedules viewings.

### C · Buyer or renter

1. Browses listings with **no account at all** — search by city, locality, budget, BHK,
   rent vs sale. Fast, server-rendered, indexable.
2. Taps *Contact owner* → details are masked, with a prompt to verify.
3. Verifies with Aadhaar / PAN / DL → contact unlocks, enquiry button goes live.
4. Messages the owner, requests a viewing, saves listings, tracks it all in one inbox.

**The anti-time-wasting mechanic**, which is what was actually asked for: verification gates
*both* sides. A buyer cannot enquire unverified; a seller cannot publish unverified. Both
see the other's badge before anyone spends an afternoon on a viewing.

---

## 3. Multi-tenancy

Many independent landlords share one deployment and one database, and must never see each
other's data.

```
users            global — one person, one login, forever
  │
  ├── org_members(org_id, user_id, role)   ← landlord side, many orgs per user
  ├── tenants.user_id                      ← when they rent somewhere
  └── verifications.user_id                ← KYC follows the person, not the org
```

**An org is a landlord account.** Self-serve: signup creates the user, a second step creates
the org and makes the caller `owner`. Owners invite `manager` colleagues. A user can belong
to several orgs and switches between them in the UI; the active org is a claim in the
session cookie, re-issued on switch.

**`org_id` is denormalised onto every management table**, including ones that could reach it
by joining upward. Isolation becomes a predicate on the table being queried rather than a
join away — a forgotten join leaks data silently, while a forgotten `WHERE org_id` on a
column sitting right there is much harder to write by accident. Costs one column per table.

### Isolation is enforced by the type system

Now that everything is TypeScript, the choke point can be a compile-time guarantee rather
than a runtime check:

```ts
// lib/auth.ts — the ONLY place an OrgCtx can be created
declare const brand: unique symbol
export type OrgCtx = { orgId: string; userId: string; role: Role; [brand]: 'OrgCtx' }

export async function requireOrg(): Promise<OrgCtx>   // verifies cookie, asserts membership
export async function requireTenant(): Promise<TenantCtx>
```

Every repository function takes the context as its first argument:

```ts
// lib/repos/units.ts
export function listUnits(ctx: OrgCtx, filters: UnitFilters) { … }
```

An `OrgCtx` cannot be fabricated — the brand makes the type unforgeable outside
`lib/auth.ts`. So it is **not possible to call a data function without having first proven
org membership**; the build fails, rather than the query returning someone else's rows.
Tenant isolation stops being a discipline you have to remember and becomes a thing the
compiler checks.

Marketplace data is scoped differently and deliberately so: listings belong to a **user**,
not an org, because individual sellers have no org. A landlord publishing from their
portfolio sets both `owner_user_id` and a nullable `org_id`.

> **Postgres RLS was considered and rejected.** Stronger in principle, but it needs a
> session-scoped `SET LOCAL app.org_id` on every connection checkout, which is awkward
> against serverless HTTP connections and easy to get subtly wrong. A branded context the
> compiler enforces is simpler, visible in the diff, and cannot be forgotten.

**Not building:** billing, plans, usage metering, custom domains. Multi-tenant *isolation*
is the interesting problem; multi-tenant *invoicing* is a Stripe integration.

---

## 4. Verification and trust

Mocked end to end — **no real KYC provider is called** — but modelled as though a provider
sits behind it, so the seam is real and swapping in Digilocker or Signzy later touches one
module.

### Document types

| Kind | Validation actually performed | Flow |
|---|---|---|
| **Aadhaar** | 12 digits + **Verhoeff checksum** — the real algorithm | Submit → mock OTP → verified |
| **PAN** | `[A-Z]{5}[0-9]{4}[A-Z]` + 4th-char entity code | Instant |
| **Driving licence** | State code + format | Instant |
| **Property papers** | Document reference + mock registry lookup | Per-property, async |

The checksums are genuine. A mock that accepts `111111111111` teaches a reviewer nothing;
one that runs Verhoeff and rejects a typo'd Aadhaar behaves like the real thing at the only
layer we can honestly implement.

**To demo the unhappy path:** an otherwise-valid Aadhaar ending in `0` is deterministically
rejected. This lets the rejected state be shown live without building an admin review queue.

### Privacy

**Full document numbers are never stored.** On submit we keep `last4` plus a salted
SHA-256 hash and discard the rest before it reaches the database. The UI shows
`XXXX XXXX 1234`. This costs about five lines and is correct handling for identity numbers
even in a demo — a seeded database full of plausible Aadhaar numbers is a bad artifact to
put on a public GitHub repo.

### Trust levels

```
unverified   → browse listings; contact masked; cannot enquire
id_verified  → contact unlocked, can enquire, can be contacted
seller_verified (id + property papers)
             → can publish listings
```

Enforced server-side at the entry point, not by hiding buttons. Badges render on listings,
enquiries and profiles so both sides see who they are dealing with.

---

## 5. Feature set

### Marketplace

Public search (city, locality, budget, BHK, furnishing, sale vs rent) · listing detail with
gallery, amenities, locality, verified-owner badge · masked contact until verified · saved
listings · enquiry with message thread · viewing requests · seller listing editor with
draft → published states · seller enquiry inbox.

### Management

Action center (overdue rent, rent due this week, leases expiring in 60 days, urgent work
orders, vacant units, move-ins/outs — counts then rows, every row a link) · properties and
units · tenants with lease history and ledger · lease lifecycle `upcoming → active → ended /
terminated` with renew and terminate · monthly invoice generation, full and partial payments,
balances, aging · maintenance workflow: tenant raises → manager triages → assigns vendor →
comment thread → resolve with cost · vendor directory · org settings and member invites ·
global `⌘K` search.

### Portal

Balance and next due date · payment history and receipts · raise and track maintenance ·
lease details.

### Stretch, in priority order

Expenses per property · document links on leases · activity log · CSV export · a compact
occupancy and collections chart.

### Deliberately not building

Listed so the gaps read as decisions rather than oversights.

- **Real payment rails.** Razorpay or Stripe onboarding would eat the runway. Payments are *recorded*; the portal's "Pay now" is clearly labelled a demo.
- **Real KYC integration.** Mocked at a clean seam, as above.
- **File uploads.** Needs blob storage and a paid provider; photos and documents are URLs.
- **Email / SMS.** A deliverability rabbit hole with nothing on screen. The mock OTP is shown in the UI.
- **Realtime.** No two reviewers are in the app simultaneously.
- **Subscription billing, applicant screening, inspections, accounting/GL, map search.** Each is a credible second product, not a second page.

---

## 6. Stack

**One Next.js application, TypeScript throughout, idiomatic App Router.** No separate API
service — with Python gone, the only justification for splitting was a runtime difference
that no longer exists.

| Choice | Why |
|---|---|
| **Next.js 15**, App Router | Server Components fetch data on the server with no client waterfall. Public listing pages are statically regenerated — the one surface that must be fast cold and indexable. |
| **TypeScript** everywhere | Request and response shapes are written once. The branded `OrgCtx` in §3 makes tenant isolation a compile-time property, which is only possible because both sides share a type system. |
| **Tailwind v4 + shadcn/ui** | "Good UI and UX" is graded explicitly. Accessible primitives owned in-repo, nothing to fight. |
| **Server Actions** for mutations | Progressive enhancement, no hand-written fetch wrappers, no client-side error plumbing. `revalidatePath` handles cache invalidation. |
| **Route Handlers** where HTTP is genuinely needed | Public listing search, `⌘K` search, auth. See §9. |
| **`useOptimistic` + `useFormStatus`** | Native. Optimistic status flips and pending states without a data library. |
| **URL `searchParams` as filter state** | Filters, sort and pagination live in the URL. Shareable, back button works, server re-renders. |
| **Zod** | One schema validates a Server Action and a Route Handler, and infers the TS type. |
| **`jose`** for JWT · **node:crypto `scrypt`** for passwords | `jose` runs in middleware; `scrypt` with `timingSafeEqual` is in the standard library, so no password dependency at all. |
| **Recharts** | Two supporting charts. Supporting cast, not the product. |
| **next-themes** | Dark mode. |

### What got dropped, and why

**TanStack Query** — with Server Components doing reads and Server Actions doing writes,
there is no client-side server-state to cache. **TanStack Table** — sorting, filtering and
pagination all happen server-side off `searchParams`, so a shared `<DataTable>` over shadcn
primitives with a column-config array is about forty lines. **Zustand** — active org lives
in the session cookie, filters live in the URL, and the command palette is local component
state; there is no global client state left to hold.

Each of these was in an earlier draft to tick a job-description box. None of them survive
contact with idiomatic App Router, and carrying a state library with nothing to put in it
is worse than not having one.

### Data

**Postgres on Neon**, via `@neondatabase/serverless`. The driver speaks HTTP rather than
holding a socket, which is the right shape for per-request serverless functions — a
traditional pool would need careful management to avoid connection exhaustion. Its tagged
template parameterises automatically, so the lazy way to write a query is also the
injection-safe way. Multi-statement work (converting an enquiry to a lease touches four
tables) runs through the driver's `transaction()`.

**No ORM.** The schema is small and the queries are legible; an ORM would add a layer
without removing one. **No Redis** — caching this workload buys latency we do not need and
costs invalidation bugs we would debug at 3am. Correct indexes are enough.

---

## 7. Repository layout

Conventional App Router. Route groups organise by surface without affecting URLs.

```
keyhold/                            github.com/Neverm1ndEZ/…
├── app/
│   ├── (public)/                   /, /listings, /listings/[id]
│   ├── (auth)/                     /login, /signup, /verify
│   ├── (buyer)/me/                 enquiries, saved, verification
│   ├── (seller)/sell/              listings, listings/new, enquiries
│   ├── (manager)/                  action center, properties, tenants, leases,
│   │                               rent, maintenance, vendors, settings
│   ├── (portal)/portal/            tenant-facing
│   └── api/                        route handlers — see §9
│
├── lib/
│   ├── db.ts                       neon client + transaction helper
│   ├── auth.ts                     session, requireOrg / requireTenant, branded ctx
│   ├── verification.ts             Verhoeff, PAN/DL formats, mock provider seam
│   ├── repos/                      listings, leases, invoices, maintenance, … (SQL)
│   ├── actions/                    server actions, grouped by domain
│   ├── schemas/                    zod — shared by actions and route handlers
│   └── format.ts                   ₹, dates, areas
│
├── components/
│   ├── ui/                         shadcn primitives
│   ├── data-table.tsx              shared table over searchParams
│   ├── listings/ · forms/ · charts/
│
├── db/
│   ├── schema.sql                  tables, enums, indexes
│   └── seed.ts                     2 orgs, 24 months of history, live listings
│
├── middleware.ts                   session check + route-group redirects
├── ARCHITECTURE.md
└── README.md                       setup, live link, demo logins, screenshots
```

One repo, one deploy, one GitHub link. No Docker, no Terraform — infrastructure we do not
run is scaffolding for its own sake.

---

## 8. Data model

```
users ─┬─ org_members ── orgs ─┬─ properties ─ units ─┬─ leases ─┬─ invoices ─ payments
       │                       │                      │          └─ documents
       │                       ├─ vendors             └─ maintenance_requests
       │                       └─ expenses                  └─ maintenance_comments
       ├─ verifications
       ├─ tenants  (tenants.user_id, nullable)
       └─ listings ─┬─ enquiries ─┬─ enquiry_messages
                    │             └─ viewings
                    └─ saved_listings
```

### Identity & trust

| Table | Key columns |
|---|---|
| `users` | id, email, password_hash, full_name, phone, **trust_level** `unverified\|id_verified\|seller_verified` |
| `orgs` | id, name, slug, city |
| `org_members` | org_id, user_id, **role** `owner\|manager` · PK (org_id, user_id) |
| `verifications` | user_id, **kind** `aadhaar\|pan\|dl\|property_papers`, **last4**, **number_hash**, **status** `pending\|verified\|rejected`, reject_reason, property_ref, submitted_at, reviewed_at |

### Marketplace

| Table | Key columns |
|---|---|
| `listings` | id, **owner_user_id**, org_id *(nullable)*, unit_id *(nullable)*, **kind** `sale\|rent`, title, description, price, deposit, address, locality, city, state, pincode, bedrooms, bathrooms, sqft, **furnishing**, available_from, amenities `text[]`, image_urls `text[]`, **papers_verified**, **status** `draft\|published\|under_offer\|closed`, published_at, view_count |
| `enquiries` | id, listing_id, buyer_user_id, message, **status** `new\|responded\|viewing_scheduled\|closed\|converted`, created_at |
| `enquiry_messages` | enquiry_id, user_id, body, created_at |
| `viewings` | enquiry_id, scheduled_at, **status** `requested\|confirmed\|completed\|cancelled` |
| `saved_listings` | user_id, listing_id · PK both |

### Management

| Table | Key columns |
|---|---|
| `properties` | org_id, name, address, locality, city, state, pincode, **type**, year_built, image_urls |
| `units` | org_id, property_id, unit_number, bedrooms, bathrooms, sqft, market_rent, **status** `occupied\|vacant\|notice\|renovation` |
| `tenants` | org_id, user_id *(nullable)*, first_name, last_name, email, phone, emergency_contact |
| `leases` | org_id, unit_id, tenant_id, start_date, end_date, rent_amount, deposit_amount, **rent_due_day**, **status** `upcoming\|active\|ended\|terminated` |
| `invoices` | org_id, lease_id, **period_month**, due_date, amount_due, **status** `open\|paid\|partial\|overdue` |
| `payments` | org_id, invoice_id, paid_on, amount, **method** `upi\|neft\|card\|cash\|cheque`, reference |
| `maintenance_requests` | org_id, unit_id, raised_by_user_id, title, description, category, **priority** `low\|medium\|high\|emergency`, **status** `open\|assigned\|in_progress\|resolved`, vendor_id, cost, opened_at, closed_at |
| `maintenance_comments` | request_id, user_id, body, created_at |
| `vendors` | org_id, name, trade, phone, email |
| `expenses` *(stretch)* | org_id, property_id, category, amount, incurred_on, vendor_id |

### Four decisions worth defending

**Invoices are separate from payments.** The lazy version puts `amount_paid` on the charge
and then cannot represent half now and half on the 20th, or two months settled at once.
Splitting the charge from the money makes balance, partial payment and overdue fall out of
the data. `UNIQUE (lease_id, period_month)` makes invoice generation idempotent, so
"generate this month's rent" is safe to double-click.

**`listings.unit_id` and `listings.org_id` are both nullable.** This single pair of columns
is the bridge. Null both → an individual seller's flat. Set both → a landlord's vacancy,
which stays linked, so leasing the unit closes the listing automatically and nobody enquires
about a flat that is gone.

**`tenants.user_id` is nullable.** A tenant added by a landlord has no login until they
accept one; a renter who arrived through the marketplace already has an account that carries
their verification with them. Nullable models both without a second table.

**`maintenance_comments` is what makes maintenance a workflow** rather than a status
dropdown. Tenant reports a leak, manager asks which room, vendor notes a part is needed.
Without the thread, the feature is a to-do list in a costume.

### Indexes

`org_id` leads every management index, then `(org_id, status, due_date)` on invoices,
`(org_id, status, priority)` on maintenance, `(org_id, unit_id, start_date DESC)` on leases.
Marketplace search is the one read-heavy path: `(status, kind, city, price)` plus a GIN
trigram index on title and locality for the text box.

### Seed

2 orgs with ~12 properties and ~140 units · ~160 tenants · 24 months of invoices and
payments with realistic late payers and gaps · ~400 work orders across every workflow stage ·
~25 vendors · **~60 published listings across Bengaluru, Pune, Mumbai and Gurugram**, mixing
individual sellers and landlord vacancies · ~40 enquiries in varying states · users at every
trust level, so each gate can be demonstrated.

Enough that the action center has real work in it on first load and the marketplace does not
look like a fresh install.

---

## 9. Server surface

Three transports, each used where it is actually the right one.

### Reads — Server Components calling `lib/repos/*` directly

No HTTP hop, no fetch waterfall, no serialization round trip. A page awaits its repository
function and renders. Filters, sort and pagination arrive as `searchParams`, so changing a
filter is a server re-render and the URL stays shareable.

### Mutations — Server Actions in `lib/actions/*`

Validated by the Zod schema, authorised by `requireOrg()` / `requireTenant()`, then
`revalidatePath`. Forms work without JavaScript and get `useOptimistic` on top.

| Operation | What it does |
|---|---|
| `createLease` · `renewLease` · `terminateLease` | Lifecycle; terminate frees the unit and closes open invoices |
| `generateInvoices(month)` | Idempotent across all active leases |
| `recordPayment` | Full or partial; recomputes invoice status and balance |
| `assignVendor` · `addComment` · `resolveRequest` | The maintenance workflow |
| `submitVerification` · `confirmOtp` | KYC; hashes and discards the raw number |
| `createListing` · `publishListing` | Gated on `seller_verified` |
| `createEnquiry` · `replyToEnquiry` · `requestViewing` | Gated on `id_verified` |
| **`publishVacancy(unitId)`** | **Bridge — vacancy becomes a listing** |
| **`convertEnquiryToLease(enquiryId)`** | **Bridge — one transaction creating tenant, lease, invoice schedule; closes the listing** |

### Route Handlers — `app/api/*`, where HTTP is genuinely required

```
POST /api/auth/login · /api/auth/signup · /api/auth/logout · /api/auth/switch-org
GET  /api/listings            public search — client-driven filters, infinite scroll
GET  /api/search?q=           ⌘K palette, debounced from the client
```

That is the honest list. Everything else is better as an action or a server-rendered read,
and inventing REST endpoints the app does not call would be ceremony.

### The action center is one query, not six

A dashboard that fires six parallel requests and pops in six times is the most common way
"fast" quietly gets lost. It is a single Server Component awaiting one repository function
that returns the whole payload.

---

## 10. Authorisation

Three independent axes:

| Axis | Question | Mechanism |
|---|---|---|
| **Org membership** | Whose data? | Branded `OrgCtx` from `requireOrg()` — compile-time, §3 |
| **Role** | Owner or manager? | `requireOrg('owner')` on member and settings operations |
| **Trust** | Verified enough? | `requireTrust('id_verified')` to enquire, `'seller_verified'` to publish |

Plus the portal's own rule: a tenant sees only rows tied to their `tenant_id`, which is why
`requireTenant()` returns a different branded type that management repositories will not
accept.

Hiding a button is not authorisation. Every gate throws when reached directly — Server
Actions are HTTP endpoints too, and are authorised as such — and the UI merely reflects the
same state.

**Session:** JWT via `jose` in an httpOnly, SameSite=Lax cookie carrying
`{ sub, orgId?, role?, trustLevel, tenantId?, exp }`, 12-hour expiry, no refresh rotation.
`middleware.ts` verifies it and redirects unauthenticated users out of protected route
groups. Stated plainly rather than hand-waved — a one-day build claiming rotating refresh
tokens would be lying about its own scope.

**Demo logins** on the login page as one-click buttons: *landlord*, *tenant*, *verified
buyer*, *unverified buyer*, *seller*. The unverified one matters — it is how a reviewer sees
the gates actually bite.

---

## 11. Screens

**Public** — `/` landing with search · `/listings` filters and results · `/listings/[id]` gallery, amenities, locality, verified badges, masked contact

**Auth** — `/login` (demo buttons) · `/signup` · `/verify` KYC wizard

**Buyer** — `/me/enquiries` · `/me/saved` · `/me/verification`

**Seller** — `/sell` · `/sell/listings` · `/sell/listings/new` · `/sell/enquiries`

**Manager** — `/` action center · `/properties` + detail · `/tenants` + detail · `/leases` + detail · `/rent` · `/maintenance` + detail · `/vendors` · `/settings/org` · `/settings/members`

**Portal** — `/portal` · `/portal/payments` · `/portal/maintenance` · `/portal/lease`

Throughout: `⌘K` command palette, optimistic status updates, `loading.tsx` skeletons on
every async boundary, empty states that say what to do next, and mobile layouts that
genuinely work — a property manager is standing in a hallway and a buyer is on a phone.

---

## 12. Deployment — and holding $0

```
GitHub  Neverm1ndEZ/keyhold
   │
   └── Vercel (Hobby)  →  one project, one URL
                          │
            Neon free ────┘
```

| Piece | Free allowance | Our usage |
|---|---|---|
| **Vercel Hobby** | 1M function invocations · 100 GB transfer · 4 hr active CPU/mo · 5,000 image transformations/mo | Nowhere near any of them |
| **Neon free** | 100 CU-hours/mo · 1 GB storage · autosuspend after 5 min · permanent, no card | Seed is ~20 MB |

Both are permanent free tiers, not trials, and neither asks for a card.

**Four decisions in this design exist specifically to hold $0:**

**Public listings are statically regenerated.** This is the important one. Neon's free
compute suspends after five minutes idle and takes about a second to wake. If a reviewer
opens the link two weeks from now, the first thing they hit is the marketplace — and
because it is ISR, it renders without touching the database at all. The cold start happens
invisibly behind their first filter click.

**A pool of ~25 images reused across the 60 seeded listings.** `next/image` bills per unique
`(src, width, quality)` variant, so a shared pool costs roughly 75 transformations in total
rather than ~900, against a 5,000 cap.

**No Blob, no KV, no Redis.** Those are the Hobby line items that actually bill, and all
three were already designed out.

**Self-hosted session auth rather than Clerk or Auth0** — no per-seat floor.

**Two caveats.** Vercel Hobby is licensed for personal, non-commercial use — fine for an
assignment and a portfolio piece, but if ProWiz ever wanted to run this for real it is a Pro
upgrade. And Neon's 1 GB is per project; at ~20 MB we have three orders of magnitude of
headroom.

---

## 13. What shipped

Everything in P0 and P1 of the original plan, plus the two bridges that were
flagged as the one thing not to cut.

| Area | State |
|---|---|
| Auth, sessions, route protection | Done — 25 automated assertions |
| Verification (Aadhaar / PAN / DL + papers) | Done — 21 assertions |
| Public marketplace, search, contact gate | Done |
| Action center | Done — one query |
| Properties, units, vacancy publishing | Done |
| Rent: invoices, aging, part payments | Done |
| Maintenance: queue, vendors, thread | Done |
| Leases, tenants, vendors, settings | Done |
| Seller listings and enquiry inbox | Done |
| Buyer enquiries and saved | Done |
| Resident portal | Done |
| **Bridge 1 — publish a vacancy** | Done |
| **Bridge 2 — convert an enquiry** | Done — 16 assertions, end to end |

Not built, by the decisions recorded in §5: real payment rails, real KYC
integration, file uploads, email/SMS, realtime, subscription billing.

### Verification

```
npm run db:check        seeded data populates every screen
npm run check:auth      password, session, route protection, contact gate
npm run check:kyc       document validation and storage privacy
npm run check:bridges   both bridges end to end, rolled back after
npm run check           tsc --noEmit
```

`db:check` asserts the demo has *content*. A dashboard rendering six zeroes is
a dead demo and that failure is invisible until someone opens the app.

### Two bugs the checks caught

**An IST date shift.** Seed dates were built from local components and
serialised with `toISOString()`. In UTC+5:30 a local-midnight date converts
back a day, so November rent was filed under 31 October, `billed_this_month`
matched zero rows, and the collection tile silently read 0%. `db:check` now
asserts every `period_month` lands on the first.

**Every vacancy was pre-listed.** The seed published all of them, so the
"List it" button never rendered and the first bridge could not actually be
tried. A third are now left unlisted.

---

## 14. Known limits

Stated rather than discovered.

- Access tokens only, no refresh rotation, 12-hour expiry.
- Login throttles at five attempts per fifteen minutes. The lockout message does
  reveal that an account exists — accepted, because telling someone their own
  account is locked is worth more than the enumeration it leaks, and the
  unknown-email path stays constant-time.
- Listing search is `ILIKE` against a trigram index rather than `tsvector`.
  Right at this size, wrong at ten times it.
- `db/push.ts` splits SQL on semicolons, which would break on a dollar-quoted
  function body. The schema has none; adding one means switching to psql.
- Role management is owner/manager only, and invites are not wired up.
