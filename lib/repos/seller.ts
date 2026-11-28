import { sql } from '../db'
import type { EnquiryStatus, ListingStatus } from '../types'

export type SellerListing = {
  id: string
  title: string
  kind: string
  price: number
  locality: string
  city: string
  status: ListingStatus
  papers_verified: boolean
  view_count: number
  image_urls: string[]
  published_at: string | null
  enquiries: number
  new_enquiries: number
  from_portfolio: boolean
}

export async function myListings(userId: string): Promise<SellerListing[]> {
  return (await sql`
    SELECT l.id, l.title, l.kind, l.price::float8 AS price,
           l.locality, l.city, l.status, l.papers_verified,
           l.view_count, l.image_urls, l.published_at,
           (l.unit_id IS NOT NULL) AS from_portfolio,
           (SELECT count(*) FROM enquiries e WHERE e.listing_id = l.id)::int
             AS enquiries,
           (SELECT count(*) FROM enquiries e
             WHERE e.listing_id = l.id AND e.status = 'new')::int
             AS new_enquiries
    FROM listings l
    WHERE l.owner_user_id = ${userId}
    ORDER BY
      CASE l.status WHEN 'published' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END,
      l.published_at DESC NULLS LAST
  `) as SellerListing[]
}

export type SellerEnquiry = {
  id: string
  message: string
  status: EnquiryStatus
  created_at: string
  listing_id: string
  listing_title: string
  listing_city: string
  listing_kind: string
  unit_id: string | null
  unit_status: string | null
  buyer_name: string
  buyer_email: string
  buyer_phone: string | null
  buyer_trust: string
  messages: number
  viewing_at: string | null
  viewing_status: string | null
}

/**
 * Every enquiry across this seller's listings.
 *
 * `unit_id` and `unit_status` ride along so the inbox can tell which enquiries
 * are convertible into a tenancy — only portfolio vacancies are, and only while
 * the unit is still vacant.
 */
export async function myEnquiries(userId: string): Promise<SellerEnquiry[]> {
  return (await sql`
    SELECT e.id, e.message, e.status, e.created_at,
           l.id AS listing_id, l.title AS listing_title,
           l.city AS listing_city, l.kind AS listing_kind,
           l.unit_id, un.status::text AS unit_status,
           u.full_name AS buyer_name, u.email AS buyer_email,
           u.phone AS buyer_phone, u.trust_level AS buyer_trust,
           (SELECT count(*) FROM enquiry_messages m
             WHERE m.enquiry_id = e.id)::int AS messages,
           v.scheduled_at AS viewing_at, v.status::text AS viewing_status
    FROM enquiries e
    JOIN listings l ON l.id = e.listing_id
    JOIN users u    ON u.id = e.buyer_user_id
    LEFT JOIN units un ON un.id = l.unit_id
    LEFT JOIN LATERAL (
      SELECT scheduled_at, status FROM viewings
      WHERE enquiry_id = e.id ORDER BY scheduled_at DESC LIMIT 1
    ) v ON true
    WHERE l.owner_user_id = ${userId}
    ORDER BY
      CASE e.status WHEN 'new' THEN 0 WHEN 'responded' THEN 1
                    WHEN 'viewing_scheduled' THEN 2 ELSE 3 END,
      e.created_at DESC
  `) as SellerEnquiry[]
}

export type ThreadMessage = {
  id: string
  body: string
  created_at: string
  author: string
  is_owner: boolean
}

export async function enquiryThread(
  enquiryId: string,
  ownerUserId: string,
): Promise<ThreadMessage[]> {
  return (await sql`
    SELECT m.id, m.body, m.created_at, u.full_name AS author,
           (m.user_id = ${ownerUserId}) AS is_owner
    FROM enquiry_messages m
    JOIN users u ON u.id = m.user_id
    WHERE m.enquiry_id = ${enquiryId}
    ORDER BY m.created_at
  `) as ThreadMessage[]
}

/** The buyer's side of the same data. */
export async function myBuyerEnquiries(userId: string) {
  return (await sql`
    SELECT e.id, e.message, e.status, e.created_at,
           l.id AS listing_id, l.title AS listing_title,
           l.city AS listing_city, l.locality, l.price::float8 AS price,
           l.kind AS listing_kind, l.image_urls, l.status::text AS listing_status,
           o.full_name AS owner_name,
           (SELECT count(*) FROM enquiry_messages m
             WHERE m.enquiry_id = e.id)::int AS messages,
           v.scheduled_at AS viewing_at, v.status::text AS viewing_status
    FROM enquiries e
    JOIN listings l ON l.id = e.listing_id
    JOIN users o    ON o.id = l.owner_user_id
    LEFT JOIN LATERAL (
      SELECT scheduled_at, status FROM viewings
      WHERE enquiry_id = e.id ORDER BY scheduled_at DESC LIMIT 1
    ) v ON true
    WHERE e.buyer_user_id = ${userId}
    ORDER BY e.created_at DESC
  `) as {
    id: string
    message: string
    status: EnquiryStatus
    created_at: string
    listing_id: string
    listing_title: string
    listing_city: string
    locality: string
    price: number
    listing_kind: string
    image_urls: string[]
    listing_status: string
    owner_name: string
    messages: number
    viewing_at: string | null
    viewing_status: string | null
  }[]
}

export async function mySavedListings(userId: string) {
  return (await sql`
    SELECT l.id, l.kind, l.title, l.price::float8 AS price, l.deposit::float8 AS deposit,
           l.locality, l.city, l.bedrooms, l.bathrooms, l.sqft, l.furnishing,
           l.image_urls, l.papers_verified, l.published_at,
           u.full_name AS owner_name, u.trust_level AS owner_trust,
           (l.unit_id IS NOT NULL) AS from_portfolio
    FROM saved_listings s
    JOIN listings l ON l.id = s.listing_id
    JOIN users u    ON u.id = l.owner_user_id
    WHERE s.user_id = ${userId}
    ORDER BY s.created_at DESC
  `) as import('./listings').ListingCard[]
}
