// Shared domain types. These mirror the Postgres enums in db/schema.sql.

export type TrustLevel = 'unverified' | 'id_verified' | 'seller_verified'
export type OrgRole = 'owner' | 'manager'
export type VerificationKind = 'aadhaar' | 'pan' | 'dl' | 'property_papers'
export type VerificationStatus = 'pending' | 'verified' | 'rejected'

export type PropertyType =
  | 'apartment'
  | 'villa'
  | 'independent_house'
  | 'plot'
  | 'commercial'

export type UnitStatus = 'occupied' | 'vacant' | 'notice' | 'renovation'
export type LeaseStatus = 'upcoming' | 'active' | 'ended' | 'terminated'
export type InvoiceStatus = 'open' | 'paid' | 'partial' | 'overdue'
export type PaymentMethod = 'upi' | 'neft' | 'card' | 'cash' | 'cheque'

export type MaintCategory =
  | 'plumbing'
  | 'electrical'
  | 'carpentry'
  | 'appliance'
  | 'painting'
  | 'pest_control'
  | 'other'

export type MaintPriority = 'low' | 'medium' | 'high' | 'emergency'
export type MaintStatus = 'open' | 'assigned' | 'in_progress' | 'resolved'

export type ListingKind = 'sale' | 'rent'
export type ListingStatus = 'draft' | 'published' | 'under_offer' | 'closed'
export type Furnishing = 'unfurnished' | 'semi_furnished' | 'fully_furnished'

export type EnquiryStatus =
  | 'new'
  | 'responded'
  | 'viewing_scheduled'
  | 'closed'
  | 'converted'

export type ViewingStatus = 'requested' | 'confirmed' | 'completed' | 'cancelled'

export type ExpenseCategory =
  | 'repairs'
  | 'property_tax'
  | 'insurance'
  | 'utilities'
  | 'management'
  | 'society'
  | 'other'

/** Trust levels are ordered: each one implies the ones before it. */
export const TRUST_ORDER: Record<TrustLevel, number> = {
  unverified: 0,
  id_verified: 1,
  seller_verified: 2,
}

export function meetsTrust(actual: TrustLevel, required: TrustLevel): boolean {
  return TRUST_ORDER[actual] >= TRUST_ORDER[required]
}
