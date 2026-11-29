import { randomUUID } from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import { config } from 'dotenv'
import { hashPassword } from '../lib/password'
import {
  hashNumber,
  lastFour,
  normalise,
  verhoeffChecksum,
} from '../lib/verification'

config({ path: '.env.local' })

const sql = neon(process.env.DATABASE_URL!)

/* ----------------------------------------------------------------- helpers */

/** Deterministic PRNG so every seed run produces the same database. */
let state = 0x6b65796c
function rnd(): number {
  state |= 0
  state = (state + 0x6d2b79f5) | 0
  let t = Math.imul(state ^ (state >>> 15), 1 | state)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1))
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]
const chance = (p: number) => rnd() < p
const picks = <T>(xs: readonly T[], n: number): T[] => {
  const pool = [...xs]
  const out: T[] = []
  for (let i = 0; i < n && pool.length; i++) {
    out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0])
  }
  return out
}

/**
 * Format a `date` column value from LOCAL components.
 *
 * `toISOString()` would convert to UTC first, and in IST (UTC+5:30) a date
 * built at local midnight lands on the previous day — which silently shifted
 * every due date and every period_month back by one, so November's rent was
 * filed under 31 October and "billed this month" found nothing.
 */
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
const addMonths = (d: Date, n: number) => {
  const x = new Date(d)
  x.setMonth(x.getMonth() + n)
  return x
}
const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)

const TODAY = new Date('2026-11-28T00:00:00Z')

/**
 * Chunked multi-row INSERT. Neon's HTTP driver is one round trip per query, so
 * inserting ~3,400 invoices one at a time would take minutes. Table and column
 * names are code-controlled; every value goes through a placeholder.
 */
async function insertMany(
  table: string,
  cols: string[],
  rows: unknown[][],
): Promise<void> {
  const CHUNK = 400
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK)
    const params: unknown[] = []
    const tuples = chunk.map(
      (r) =>
        `(${r
          .map((v) => {
            params.push(v)
            return `$${params.length}`
          })
          .join(',')})`,
    )
    await sql.query(
      `INSERT INTO ${table} (${cols.join(',')}) VALUES ${tuples.join(',')}`,
      params,
    )
  }
  console.log(`  ${table}: ${rows.length}`)
}

/* ------------------------------------------------------------------ fixtures */

const IMAGES = [
  '1545324418-cc1a3fa10c00', '1512917774080-9991f1c4c750',
  '1570129477492-45c003edd2be', '1484154218962-a197022b5858',
  '1502672260266-1c1ef2d93688', '1560448204-e02f11c3d0e2',
  '1493809842364-78817add7ffb', '1522708323590-d24dbb6b0267',
  '1600596542815-ffad4c1539a9', '1600607687939-ce8a6c25118c',
  '1600585154340-be6161a56a0c', '1600047509807-ba8f99d2cdde',
  '1600566753190-17f0baa2a6c3', '1600210492486-724fe5c67fb0',
  '1600585154526-990dced4db0d', '1600573472550-8090b5e0745e',
  '1605276374104-dee2a0ed3cd6', '1583608205776-bfd35f0d9f83',
  '1598928506311-c55ded91a20c', '1586023492125-27b2c045efd7',
].map((id) => `https://images.unsplash.com/photo-${id}?w=1200&q=70`)

// A shared pool keeps next/image transformations far under the Hobby cap:
// ~20 unique sources instead of one per listing.
const imgs = (n: number) => picks(IMAGES, n)

type City = {
  city: string
  state: string
  pin: string
  depositMonths: number
  localities: string[]
}

const CITIES: City[] = [
  {
    city: 'Bengaluru',
    state: 'Karnataka',
    pin: '5600',
    depositMonths: 10,
    localities: ['Indiranagar', 'Koramangala', 'HSR Layout', 'Whitefield', 'Jayanagar', 'Hebbal', 'JP Nagar'],
  },
  {
    city: 'Mumbai',
    state: 'Maharashtra',
    pin: '4000',
    depositMonths: 3,
    localities: ['Bandra West', 'Andheri East', 'Powai', 'Lower Parel', 'Chembur', 'Goregaon'],
  },
  {
    city: 'Pune',
    state: 'Maharashtra',
    pin: '4110',
    depositMonths: 4,
    localities: ['Koregaon Park', 'Baner', 'Viman Nagar', 'Kothrud', 'Hinjewadi'],
  },
  {
    city: 'Gurugram',
    state: 'Haryana',
    pin: '1220',
    depositMonths: 2,
    localities: ['DLF Phase 3', 'Sector 56', 'Golf Course Road', 'Sohna Road', 'Sector 49'],
  },
]

const FIRST = ['Aarav','Vivaan','Aditya','Rohan','Karan','Ishaan','Arjun','Kabir','Nikhil','Siddharth','Ananya','Diya','Meera','Priya','Kavya','Sneha','Riya','Neha','Pooja','Shreya','Rahul','Varun','Manish','Deepak','Sanjay','Anita','Rekha','Lakshmi','Divya','Tanvi']
const LAST = ['Sharma','Verma','Reddy','Nair','Iyer','Gupta','Mehta','Shah','Rao','Kulkarni','Desai','Joshi','Patel','Singh','Chopra','Bose','Banerjee','Pillai','Kapoor','Malhotra']

const AMENITIES = ['Lift','Power backup','Covered parking','24x7 security','Gym','Swimming pool',"Children's play area",'Clubhouse','Piped gas','Rainwater harvesting','Modular kitchen','Wardrobes','Gated community','Visitor parking','Park facing']

const PROPERTY_NAMES = ['Residency','Heights','Enclave','Grandeur','Meadows','Sanctuary','Terraces','Pavilion','Greens','Crest','Palms','Horizon']
const MAINT_TITLES: Record<string, string[]> = {
  plumbing: ['Leaking kitchen tap', 'Bathroom drain blocked', 'Low water pressure', 'Geyser not heating'],
  electrical: ['Bedroom socket sparking', 'MCB tripping repeatedly', 'Balcony light not working', 'Fan wobbling'],
  carpentry: ['Wardrobe door off its hinge', 'Main door lock jammed', 'Window latch broken'],
  appliance: ['Chimney not drawing', 'Washing machine inlet leaking', 'AC not cooling'],
  painting: ['Seepage patch on bedroom wall', 'Repaint after move-out'],
  pest_control: ['Cockroach problem in kitchen', 'Termites near wardrobe'],
  other: ['Intercom not working', 'Society gate access card lost'],
}
const CATEGORIES = Object.keys(MAINT_TITLES) as (keyof typeof MAINT_TITLES)[]
const VENDOR_NAMES = ['Sai','Balaji','Krishna','Ganesh','Anand','Sunrise','Perfect','Reliable','Quickfix','Prime','Metro','Urban']
const VENDOR_SUFFIX = ['Services','Solutions','Works','Enterprises','& Co']

const name = () => ({ first: pick(FIRST), last: pick(LAST) })
const email = (f: string, l: string, i: number) =>
  `${f.toLowerCase()}.${l.toLowerCase()}${i}@example.in`
const phone = () => `+91 ${int(70, 99)}${int(10000000, 99999999)}`.slice(0, 17)
const pincode = (c: City) => `${c.pin}${int(10, 99)}`

/** A valid 12-digit Aadhaar: random payload plus a real Verhoeff check digit. */
function aadhaar(endingZero = false): string {
  let payload = String(int(2, 9))
  for (let i = 0; i < 10; i++) payload += int(0, 9)
  const full = payload + verhoeffChecksum(payload)
  if (endingZero !== full.endsWith('0')) return aadhaar(endingZero)
  return full
}
function pan(): string {
  const L = () => String.fromCharCode(65 + int(0, 25))
  return `${L()}${L()}${L()}P${L()}${int(1000, 9999)}${L()}`
}

/* --------------------------------------------------------------------- main */

type Row = unknown[]

async function main() {
  console.log('clearing…')
  await sql.query(`TRUNCATE
    saved_listings, viewings, enquiry_messages, enquiries, listings,
    expenses, maintenance_comments, maintenance_requests, vendors,
    payments, invoices, leases, tenants, units, properties,
    verifications, org_members, orgs, users RESTART IDENTITY CASCADE`)

  /* ---------------------------------------------------------------- users */
  const pw = await hashPassword('demo1234')

  const orgA = { id: randomUUID(), name: 'Sharma Properties', slug: 'sharma-properties', city: 'Bengaluru' }
  const orgB = { id: randomUUID(), name: 'Raheja Rentals', slug: 'raheja-rentals', city: 'Mumbai' }

  const demo = {
    landlord: { id: randomUUID(), email: 'landlord@keyhold.in', name: 'Rajesh Sharma', trust: 'seller_verified' },
    manager: { id: randomUUID(), email: 'manager@keyhold.in', name: 'Priya Nair', trust: 'id_verified' },
    landlordB: { id: randomUUID(), email: 'landlord2@keyhold.in', name: 'Farah Raheja', trust: 'seller_verified' },
    tenant: { id: randomUUID(), email: 'tenant@keyhold.in', name: 'Ananya Iyer', trust: 'id_verified' },
    buyer: { id: randomUUID(), email: 'buyer@keyhold.in', name: 'Karan Mehta', trust: 'id_verified' },
    newbuyer: { id: randomUUID(), email: 'new@keyhold.in', name: 'Sneha Gupta', trust: 'unverified' },
    seller: { id: randomUUID(), email: 'seller@keyhold.in', name: 'Vikram Desai', trust: 'seller_verified' },
  }

  const userRows: Row[] = Object.values(demo).map((u) => [
    u.id, u.email, pw, u.name, phone(), u.trust,
  ])

  // Extra sellers so the marketplace is not all from one account.
  const sellers: { id: string; name: string }[] = []
  for (let i = 0; i < 14; i++) {
    const n = name()
    const id = randomUUID()
    sellers.push({ id, name: `${n.first} ${n.last}` })
    userRows.push([id, email(n.first, n.last, 100 + i), pw, `${n.first} ${n.last}`, phone(), chance(0.8) ? 'seller_verified' : 'id_verified'])
  }
  // Extra buyers to populate enquiry threads.
  const buyers: { id: string; name: string }[] = [{ id: demo.buyer.id, name: demo.buyer.name }]
  for (let i = 0; i < 16; i++) {
    const n = name()
    const id = randomUUID()
    buyers.push({ id, name: `${n.first} ${n.last}` })
    userRows.push([id, email(n.first, n.last, 200 + i), pw, `${n.first} ${n.last}`, phone(), 'id_verified'])
  }

  await insertMany('users', ['id', 'email', 'password_hash', 'full_name', 'phone', 'trust_level'], userRows)

  await insertMany('orgs', ['id', 'name', 'slug', 'city'],
    [[orgA.id, orgA.name, orgA.slug, orgA.city], [orgB.id, orgB.name, orgB.slug, orgB.city]])

  await insertMany('org_members', ['org_id', 'user_id', 'role'], [
    [orgA.id, demo.landlord.id, 'owner'],
    [orgA.id, demo.manager.id, 'manager'],
    [orgB.id, demo.landlordB.id, 'owner'],
  ])

  /* -------------------------------------------------------- verifications */
  const verifRows: Row[] = []
  const addVerif = (userId: string, kind: 'aadhaar' | 'pan', status: string, reason?: string) => {
    const raw = kind === 'aadhaar' ? aadhaar(status === 'rejected') : pan()
    const n = normalise(kind, raw)
    verifRows.push([randomUUID(), userId, kind, lastFour(n), hashNumber(n), status, reason ?? null])
  }
  for (const u of [demo.landlord, demo.manager, demo.landlordB, demo.tenant, demo.buyer, demo.seller]) {
    addVerif(u.id, 'aadhaar', 'verified')
    addVerif(u.id, 'pan', 'verified')
  }
  for (const s of sellers) addVerif(s.id, 'aadhaar', 'verified')
  for (const b of buyers.slice(1)) addVerif(b.id, 'aadhaar', 'verified')
  // One rejected record so the unhappy path is visible without an admin queue.
  addVerif(demo.newbuyer.id, 'aadhaar', 'rejected', 'UIDAI records do not match the name on this account.')
  await insertMany('verifications', ['id', 'user_id', 'kind', 'last4', 'number_hash', 'status', 'reject_reason'], verifRows)

  /* ----------------------------------------------------------- properties */
  const propRows: Row[] = []
  const unitRows: Row[] = []
  const units: {
    id: string; orgId: string; propId: string; number: string
    beds: number; baths: number; sqft: number; rent: number
    status: string; city: City; locality: string; address: string
  }[] = []

  const orgPlan = [
    { org: orgA, cities: [CITIES[0], CITIES[2]], count: 7 },
    { org: orgB, cities: [CITIES[1], CITIES[3]], count: 5 },
  ]

  for (const plan of orgPlan) {
    for (let p = 0; p < plan.count; p++) {
      const c = pick(plan.cities)
      const locality = pick(c.localities)
      const propId = randomUUID()
      const pname = `${pick(LAST)} ${pick(PROPERTY_NAMES)}`
      const address = `${int(1, 120)}, ${locality} Main Road`
      propRows.push([
        propId, plan.org.id, pname, address, locality, c.city, c.state,
        pincode(c), pick(['apartment', 'apartment', 'villa', 'independent_house']),
        int(2005, 2022), imgs(3),
      ])

      const n = int(8, 16)
      for (let u = 0; u < n; u++) {
        const beds = pick([1, 2, 2, 3, 3, 4])
        const sqft = beds * int(380, 520)
        const base = c.city === 'Mumbai' ? 32000 : c.city === 'Gurugram' ? 24000 : 20000
        const rent = Math.round(((base * beds) / 2 + int(-3000, 6000)) / 500) * 500
        const status = chance(0.12) ? 'vacant' : chance(0.04) ? 'renovation' : chance(0.05) ? 'notice' : 'occupied'
        const id = randomUUID()
        unitRows.push([id, plan.org.id, propId, `${int(1, 12)}0${u + 1}`, beds, Math.max(1, beds - 1), sqft, rent, status])
        units.push({ id, orgId: plan.org.id, propId, number: `${u + 1}`, beds, baths: Math.max(1, beds - 1), sqft, rent, status, city: c, locality, address })
      }
    }
  }
  await insertMany('properties', ['id', 'org_id', 'name', 'address', 'locality', 'city', 'state', 'pincode', 'type', 'year_built', 'image_urls'], propRows)
  await insertMany('units', ['id', 'org_id', 'property_id', 'unit_number', 'bedrooms', 'bathrooms', 'sqft', 'market_rent', 'status'], unitRows)

  /* -------------------------------------------------- tenants and leases */
  const tenantRows: Row[] = []
  const leaseRows: Row[] = []
  const invoiceRows: Row[] = []
  const paymentRows: Row[] = []

  const occupied = units.filter((u) => u.status === 'occupied' || u.status === 'notice')
  let demoTenantAssigned = false

  for (const unit of occupied) {
    const n = name()
    const tenantId = randomUUID()
    const isDemo = !demoTenantAssigned && unit.orgId === orgA.id
    if (isDemo) demoTenantAssigned = true

    tenantRows.push([
      tenantId, unit.orgId, isDemo ? demo.tenant.id : null,
      isDemo ? 'Ananya' : n.first, isDemo ? 'Iyer' : n.last,
      isDemo ? demo.tenant.email : email(n.first, n.last, int(1, 999)),
      phone(), `${pick(FIRST)} ${pick(LAST)} · ${phone()}`,
    ])

    // Lease started 1–22 months ago, running 11 months.
    const monthsAgo = int(1, 22)
    const start = monthStart(addMonths(TODAY, -monthsAgo))
    const end = addDays(addMonths(start, 11), -1)
    const leaseId = randomUUID()
    const dueDay = pick([1, 3, 5, 5, 7, 10])
    const deposit = unit.rent * unit.city.depositMonths
    const status = end < TODAY ? 'ended' : 'active'

    leaseRows.push([leaseId, unit.orgId, unit.id, tenantId, ymd(start), ymd(end), unit.rent, deposit, dueDay, status])

    // Monthly invoices from lease start through *next* month: rent is billed in
    // advance, and without the forward month the "due this week" tile is empty.
    const horizon = addMonths(monthStart(TODAY), 1)
    for (let m = 0; ; m++) {
      const period = addMonths(start, m)
      if (period > horizon || period > end) break
      const due = new Date(period.getFullYear(), period.getMonth(), dueDay)
      const invId = randomUUID()
      const thisMonth = monthStart(TODAY)
      const isCurrent = period.getTime() === thisMonth.getTime()
      const isFuture = period > thisMonth

      // Most rent gets paid. A minority is late, partial or still open — which
      // is what gives the action center real work on first load.
      const roll = rnd()
      let invStatus: string
      if (isFuture) invStatus = 'open'
      else if (isCurrent) invStatus = roll < 0.55 ? 'paid' : roll < 0.75 ? 'open' : 'overdue'
      else if (m === 0) invStatus = 'paid'
      else invStatus = roll < 0.88 ? 'paid' : roll < 0.94 ? 'partial' : 'overdue'

      if (due < TODAY && invStatus === 'open') invStatus = 'overdue'
      invoiceRows.push([invId, unit.orgId, leaseId, ymd(period), ymd(due), unit.rent, invStatus])

      if (invStatus === 'paid') {
        paymentRows.push([randomUUID(), unit.orgId, invId, ymd(addDays(due, int(-3, 6))), unit.rent, pick(['upi', 'upi', 'upi', 'neft', 'card', 'cheque']), `TXN${int(100000, 999999)}`])
      } else if (invStatus === 'partial') {
        paymentRows.push([randomUUID(), unit.orgId, invId, ymd(addDays(due, int(0, 10))), Math.round(unit.rent * pick([0.4, 0.5, 0.6])), pick(['upi', 'neft']), `TXN${int(100000, 999999)}`])
      }
    }
  }

  // A few leases expiring inside 60 days, so the renewal worklist is populated.
  //
  // Each gets its OWN tenant. Pointing them all at tenantRows[0] made the demo
  // tenant look like they rented seven flats, which turned their portal into
  // nonsense: several invoices for the same month at different rents.
  for (const unit of picks(occupied, 6)) {
    const n = name()
    const tenantId = randomUUID()
    tenantRows.push([
      tenantId, unit.orgId, null, n.first, n.last,
      email(n.first, n.last, int(1000, 1999)), phone(),
      `${pick(FIRST)} ${pick(LAST)} · ${phone()}`,
    ])
    const start = addMonths(TODAY, -11)
    const end = addDays(TODAY, int(10, 58))
    leaseRows.push([randomUUID(), unit.orgId, unit.id, tenantId, ymd(start), ymd(end), unit.rent, unit.rent * 2, 5, 'active'])
  }

  await insertMany('tenants', ['id', 'org_id', 'user_id', 'first_name', 'last_name', 'email', 'phone', 'emergency_contact'], tenantRows)
  await insertMany('leases', ['id', 'org_id', 'unit_id', 'tenant_id', 'start_date', 'end_date', 'rent_amount', 'deposit_amount', 'rent_due_day', 'status'], leaseRows)
  await insertMany('invoices', ['id', 'org_id', 'lease_id', 'period_month', 'due_date', 'amount_due', 'status'], invoiceRows)
  await insertMany('payments', ['id', 'org_id', 'invoice_id', 'paid_on', 'amount', 'method', 'reference'], paymentRows)

  /* -------------------------------------------------- vendors, maintenance */
  const vendorRows: Row[] = []
  const vendors: { id: string; orgId: string; trade: string }[] = []
  for (const org of [orgA, orgB]) {
    for (let i = 0; i < 13; i++) {
      const id = randomUUID()
      const trade = pick(CATEGORIES)
      vendors.push({ id, orgId: org.id, trade })
      vendorRows.push([id, org.id, `${pick(VENDOR_NAMES)} ${pick(VENDOR_SUFFIX)}`, trade, phone(), null])
    }
  }
  await insertMany('vendors', ['id', 'org_id', 'name', 'trade', 'phone', 'email'], vendorRows)

  const maintRows: Row[] = []
  const commentRows: Row[] = []
  for (let i = 0; i < 400; i++) {
    const unit = pick(units)
    const category = pick(CATEGORIES)
    const status = pick(['open', 'open', 'assigned', 'in_progress', 'resolved', 'resolved', 'resolved'])
    const priority = pick(['low', 'medium', 'medium', 'high', 'emergency'])
    const opened = addDays(TODAY, -int(0, 300))
    const resolved = status === 'resolved'
    const vendor = status === 'open' ? null : pick(vendors.filter((v) => v.orgId === unit.orgId))
    const id = randomUUID()

    maintRows.push([
      id, unit.orgId, unit.id, chance(0.5) ? demo.tenant.id : null,
      pick(MAINT_TITLES[category]), 'Reported by the tenant. Please take a look and confirm a visit time.',
      category, priority, status, vendor?.id ?? null,
      resolved ? int(400, 9000) : null, opened.toISOString(),
      resolved ? addDays(opened, int(1, 9)).toISOString() : null,
    ])

    if (status !== 'open') {
      commentRows.push([randomUUID(), id, demo.manager.id, 'Noted — assigning a vendor today.', addDays(opened, 1).toISOString()])
      if (resolved) {
        commentRows.push([randomUUID(), id, demo.manager.id, 'Work completed and verified with the tenant.', addDays(opened, int(2, 9)).toISOString()])
      }
    }
  }
  await insertMany('maintenance_requests', ['id', 'org_id', 'unit_id', 'raised_by_user_id', 'title', 'description', 'category', 'priority', 'status', 'vendor_id', 'cost', 'opened_at', 'closed_at'], maintRows)
  await insertMany('maintenance_comments', ['id', 'request_id', 'user_id', 'body', 'created_at'], commentRows)

  /* ------------------------------------------------------------- expenses */
  const expenseRows: Row[] = []
  for (let i = 0; i < 900; i++) {
    const prop = pick(propRows)
    expenseRows.push([
      randomUUID(), prop[1], prop[0],
      pick(['repairs', 'property_tax', 'insurance', 'utilities', 'management', 'society', 'other']),
      int(1500, 85000), ymd(addDays(TODAY, -int(0, 700))), null,
    ])
  }
  await insertMany('expenses', ['id', 'org_id', 'property_id', 'category', 'amount', 'incurred_on', 'vendor_id'], expenseRows)

  /* ------------------------------------------------------------- listings */
  const listingRows: Row[] = []
  const listings: { id: string; ownerId: string }[] = []

  // (a) Landlord vacancies published to the marketplace — the bridge.
  //
  // Only some of them. If every vacancy were already listed, the "List it"
  // button would never render and nobody could actually try the bridge — the
  // single most interesting thing in the app would be invisible.
  const vacant = units.filter((u) => u.status === 'vacant')
  const listedVacancies = vacant.filter((_, i) => i % 3 !== 0)
  for (const unit of listedVacancies) {
    const id = randomUUID()
    const owner = unit.orgId === orgA.id ? demo.landlord.id : demo.landlordB.id
    listings.push({ id, ownerId: owner })
    listingRows.push([
      id, owner, unit.orgId, unit.id, 'rent',
      `${unit.beds} BHK in ${unit.locality}`,
      `Well-maintained ${unit.beds} BHK with ${unit.baths} bathrooms in ${unit.locality}, ${unit.city.city}. Close to schools, metro and daily needs. Managed professionally — maintenance requests handled through the app.`,
      unit.rent, unit.rent * unit.city.depositMonths,
      unit.address, unit.locality, unit.city.city, unit.city.state, pincode(unit.city),
      unit.beds, unit.baths, unit.sqft,
      pick(['semi_furnished', 'fully_furnished', 'unfurnished']),
      ymd(addDays(TODAY, int(0, 30))), picks(AMENITIES, int(4, 8)), imgs(int(3, 5)),
      true, 'published', addDays(TODAY, -int(1, 40)).toISOString(), int(20, 400),
    ])
  }

  // (b) Individual sellers, both sale and rent.
  for (let i = 0; i < 46; i++) {
    const c = pick(CITIES)
    const locality = pick(c.localities)
    const beds = pick([1, 2, 2, 3, 3, 4])
    const sqft = beds * int(400, 560)
    const kind = chance(0.45) ? 'sale' : 'rent'
    const rent = Math.round(((c.city === 'Mumbai' ? 34000 : 21000) * beds) / 2 / 500) * 500
    const price = kind === 'sale' ? int(55, 320) * 100000 : rent
    const seller = pick(sellers)
    const id = randomUUID()
    const verified = chance(0.75)
    listings.push({ id, ownerId: seller.id })

    listingRows.push([
      id, seller.id, null, null, kind,
      `${beds} BHK ${kind === 'sale' ? 'for sale' : 'for rent'} in ${locality}`,
      `Spacious ${beds} BHK in ${locality}, ${c.city}. ${pick(['East facing with good ventilation.', 'Corner unit, very quiet.', 'Recently renovated.', 'Park facing with open views.'])} ${pick(['Walking distance to the metro.', 'Close to IT parks and schools.', 'Excellent connectivity.'])}`,
      price, kind === 'rent' ? rent * c.depositMonths : null,
      `${int(1, 90)}, ${locality}`, locality, c.city, c.state, pincode(c),
      beds, Math.max(1, beds - 1), sqft,
      pick(['unfurnished', 'semi_furnished', 'fully_furnished']),
      kind === 'rent' ? ymd(addDays(TODAY, int(0, 45))) : null,
      picks(AMENITIES, int(3, 8)), imgs(int(3, 5)),
      verified, chance(0.92) ? 'published' : 'draft',
      addDays(TODAY, -int(1, 60)).toISOString(), int(5, 600),
    ])
  }
  await insertMany('listings', ['id', 'owner_user_id', 'org_id', 'unit_id', 'kind', 'title', 'description', 'price', 'deposit', 'address', 'locality', 'city', 'state', 'pincode', 'bedrooms', 'bathrooms', 'sqft', 'furnishing', 'available_from', 'amenities', 'image_urls', 'papers_verified', 'status', 'published_at', 'view_count'], listingRows)

  /* ---------------------------------------------------- enquiries, saved */
  const enqRows: Row[] = []
  const msgRows: Row[] = []
  const viewRows: Row[] = []
  const seen = new Set<string>()

  for (let i = 0; i < 44; i++) {
    const listing = pick(listings)
    const buyer = pick(buyers)
    if (buyer.id === listing.ownerId) continue
    const key = `${listing.id}:${buyer.id}`
    if (seen.has(key)) continue
    seen.add(key)

    const id = randomUUID()
    const status = pick(['new', 'new', 'responded', 'responded', 'viewing_scheduled', 'closed'])
    const created = addDays(TODAY, -int(0, 30))
    enqRows.push([id, listing.id, buyer.id, pick([
      'Hi, is this still available? I can move in next month.',
      'Interested — could we schedule a visit this weekend?',
      'Is the deposit negotiable? Looking for a long-term rental.',
      'Does the unit get good natural light? Also, is parking included?',
    ]), status, created.toISOString()])

    msgRows.push([randomUUID(), id, buyer.id, 'Looking forward to hearing from you.', addDays(created, 0).toISOString()])
    if (status !== 'new') {
      msgRows.push([randomUUID(), id, listing.ownerId, 'Yes, it is available. Happy to arrange a viewing — what time suits you?', addDays(created, 1).toISOString()])
    }
    if (status === 'viewing_scheduled') {
      viewRows.push([randomUUID(), id, addDays(TODAY, int(1, 10)).toISOString(), 'confirmed'])
    }
  }
  await insertMany('enquiries', ['id', 'listing_id', 'buyer_user_id', 'message', 'status', 'created_at'], enqRows)
  await insertMany('enquiry_messages', ['id', 'enquiry_id', 'user_id', 'body', 'created_at'], msgRows)
  await insertMany('viewings', ['id', 'enquiry_id', 'scheduled_at', 'status'], viewRows)

  const savedRows: Row[] = []
  const savedSeen = new Set<string>()
  for (const l of picks(listings, 9)) {
    const k = `${demo.buyer.id}:${l.id}`
    if (savedSeen.has(k) || l.ownerId === demo.buyer.id) continue
    savedSeen.add(k)
    savedRows.push([demo.buyer.id, l.id])
  }
  await insertMany('saved_listings', ['user_id', 'listing_id'], savedRows)

  console.log('\nseeded. demo logins (password: demo1234)')
  for (const [k, v] of Object.entries(demo)) console.log(`  ${k.padEnd(10)} ${v.email}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
