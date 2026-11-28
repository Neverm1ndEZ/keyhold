-- Keyhold — schema
-- Apply with: npm run db:push

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------- enums
CREATE TYPE trust_level         AS ENUM ('unverified','id_verified','seller_verified');
CREATE TYPE org_role            AS ENUM ('owner','manager');
CREATE TYPE verification_kind   AS ENUM ('aadhaar','pan','dl','property_papers');
CREATE TYPE verification_status AS ENUM ('pending','verified','rejected');
CREATE TYPE property_type       AS ENUM ('apartment','villa','independent_house','plot','commercial');
CREATE TYPE unit_status         AS ENUM ('occupied','vacant','notice','renovation');
CREATE TYPE lease_status        AS ENUM ('upcoming','active','ended','terminated');
CREATE TYPE invoice_status      AS ENUM ('open','paid','partial','overdue');
CREATE TYPE payment_method      AS ENUM ('upi','neft','card','cash','cheque');
CREATE TYPE maint_category      AS ENUM ('plumbing','electrical','carpentry','appliance','painting','pest_control','other');
CREATE TYPE maint_priority      AS ENUM ('low','medium','high','emergency');
CREATE TYPE maint_status        AS ENUM ('open','assigned','in_progress','resolved');
CREATE TYPE listing_kind        AS ENUM ('sale','rent');
CREATE TYPE listing_status      AS ENUM ('draft','published','under_offer','closed');
CREATE TYPE furnishing          AS ENUM ('unfurnished','semi_furnished','fully_furnished');
CREATE TYPE enquiry_status      AS ENUM ('new','responded','viewing_scheduled','closed','converted');
CREATE TYPE viewing_status      AS ENUM ('requested','confirmed','completed','cancelled');
CREATE TYPE expense_category    AS ENUM ('repairs','property_tax','insurance','utilities','management','society','other');

-- ---------------------------------------------------------------- identity
CREATE TABLE users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email           text NOT NULL UNIQUE,         -- always stored lowercased
  password_hash   text NOT NULL,                -- scrypt: N$r$p$salt$hash
  full_name       text NOT NULL,
  phone           text,
  trust_level     trust_level NOT NULL DEFAULT 'unverified',
  failed_attempts int NOT NULL DEFAULT 0,       -- login throttling
  locked_until    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE orgs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  slug       text NOT NULL UNIQUE,
  city       text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE org_members (
  org_id     uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       org_role NOT NULL DEFAULT 'manager',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);
CREATE INDEX ON org_members (user_id);

-- Full document numbers are NEVER stored: last4 + salted hash only.
CREATE TABLE verifications (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          verification_kind NOT NULL,
  last4         text NOT NULL,
  number_hash   text NOT NULL,
  status        verification_status NOT NULL DEFAULT 'pending',
  reject_reason text,
  property_ref  text,                           -- for property_papers
  otp_code      text,                           -- mock OTP, surfaced in the UI
  submitted_at  timestamptz NOT NULL DEFAULT now(),
  reviewed_at   timestamptz
);
CREATE INDEX ON verifications (user_id, kind);

-- ---------------------------------------------------------------- management
CREATE TABLE properties (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  name       text NOT NULL,
  address    text NOT NULL,
  locality   text NOT NULL,
  city       text NOT NULL,
  state      text NOT NULL,
  pincode    text NOT NULL,
  type       property_type NOT NULL,
  year_built int,
  image_urls text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON properties (org_id);

CREATE TABLE units (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_number text NOT NULL,
  bedrooms    int NOT NULL,
  bathrooms   int NOT NULL,
  sqft        int NOT NULL,
  market_rent numeric(12,2) NOT NULL,
  status      unit_status NOT NULL DEFAULT 'vacant',
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (property_id, unit_number)
);
CREATE INDEX ON units (org_id, property_id);
CREATE INDEX ON units (org_id, status);

CREATE TABLE tenants (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id           uuid REFERENCES users(id) ON DELETE SET NULL,
  first_name        text NOT NULL,
  last_name         text NOT NULL,
  email             text NOT NULL,
  phone             text,
  emergency_contact text,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tenants (org_id);
CREATE INDEX ON tenants (user_id);

CREATE TABLE leases (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  unit_id        uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  tenant_id      uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  start_date     date NOT NULL,
  end_date       date NOT NULL,
  rent_amount    numeric(12,2) NOT NULL,
  deposit_amount numeric(12,2) NOT NULL,
  rent_due_day   int NOT NULL DEFAULT 5 CHECK (rent_due_day BETWEEN 1 AND 28),
  status         lease_status NOT NULL DEFAULT 'upcoming',
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date > start_date)
);
CREATE INDEX ON leases (org_id, unit_id, start_date DESC);
CREATE INDEX ON leases (org_id, status, end_date);
CREATE INDEX ON leases (tenant_id);

CREATE TABLE invoices (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  lease_id     uuid NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  period_month date NOT NULL,                   -- always the 1st of the month
  due_date     date NOT NULL,
  amount_due   numeric(12,2) NOT NULL,
  status       invoice_status NOT NULL DEFAULT 'open',
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lease_id, period_month)               -- makes generation idempotent
);
CREATE INDEX ON invoices (org_id, status, due_date);
CREATE INDEX ON invoices (lease_id, period_month DESC);

CREATE TABLE payments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  paid_on    date NOT NULL,
  amount     numeric(12,2) NOT NULL CHECK (amount > 0),
  method     payment_method NOT NULL,
  reference  text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON payments (org_id, paid_on DESC);
CREATE INDEX ON payments (invoice_id);

CREATE TABLE vendors (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  name       text NOT NULL,
  trade      maint_category NOT NULL,
  phone      text,
  email      text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON vendors (org_id, trade);

CREATE TABLE maintenance_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  unit_id           uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  raised_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  title             text NOT NULL,
  description       text NOT NULL,
  category          maint_category NOT NULL,
  priority          maint_priority NOT NULL DEFAULT 'medium',
  status            maint_status NOT NULL DEFAULT 'open',
  vendor_id         uuid REFERENCES vendors(id) ON DELETE SET NULL,
  cost              numeric(12,2),
  opened_at         timestamptz NOT NULL DEFAULT now(),
  closed_at         timestamptz
);
CREATE INDEX ON maintenance_requests (org_id, status, priority);
CREATE INDEX ON maintenance_requests (org_id, unit_id);

CREATE TABLE maintenance_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id) ON DELETE SET NULL,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON maintenance_comments (request_id, created_at);

CREATE TABLE expenses (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  category    expense_category NOT NULL,
  amount      numeric(12,2) NOT NULL,
  incurred_on date NOT NULL,
  vendor_id   uuid REFERENCES vendors(id) ON DELETE SET NULL,
  note        text
);
CREATE INDEX ON expenses (org_id, property_id, incurred_on DESC);

-- ---------------------------------------------------------------- marketplace
-- unit_id and org_id are both nullable, and that pair is the bridge:
--   NULL, NULL -> an individual seller's property
--   SET,  SET  -> a landlord's vacancy published from their portfolio, which
--                 stays linked so leasing the unit closes the listing.
CREATE TABLE listings (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id          uuid REFERENCES orgs(id) ON DELETE SET NULL,
  unit_id         uuid REFERENCES units(id) ON DELETE SET NULL,
  kind            listing_kind NOT NULL,
  title           text NOT NULL,
  description     text NOT NULL,
  price           numeric(14,2) NOT NULL,
  deposit         numeric(14,2),
  address         text NOT NULL,
  locality        text NOT NULL,
  city            text NOT NULL,
  state           text NOT NULL,
  pincode         text NOT NULL,
  bedrooms        int NOT NULL,
  bathrooms       int NOT NULL,
  sqft            int NOT NULL,
  furnishing      furnishing NOT NULL DEFAULT 'unfurnished',
  available_from  date,
  amenities       text[] NOT NULL DEFAULT '{}',
  image_urls      text[] NOT NULL DEFAULT '{}',
  papers_verified boolean NOT NULL DEFAULT false,
  status          listing_status NOT NULL DEFAULT 'draft',
  published_at    timestamptz,
  view_count      int NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON listings (status, kind, city, price);
CREATE INDEX ON listings (owner_user_id);
CREATE INDEX ON listings (unit_id);
CREATE INDEX listings_trgm_idx ON listings
  USING gin ((title || ' ' || locality || ' ' || city) gin_trgm_ops);

CREATE TABLE enquiries (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id    uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message       text NOT NULL,
  status        enquiry_status NOT NULL DEFAULT 'new',
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_user_id)
);
CREATE INDEX ON enquiries (buyer_user_id, created_at DESC);
CREATE INDEX ON enquiries (listing_id, created_at DESC);

CREATE TABLE enquiry_messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id uuid NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON enquiry_messages (enquiry_id, created_at);

CREATE TABLE viewings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id   uuid NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  scheduled_at timestamptz NOT NULL,
  status       viewing_status NOT NULL DEFAULT 'requested',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON viewings (enquiry_id);

CREATE TABLE saved_listings (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
