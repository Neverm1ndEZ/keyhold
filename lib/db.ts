import { neon } from '@neondatabase/serverless'

/**
 * Neon's HTTP client. Each query is one request, which is the right shape for
 * per-request serverless functions — no socket to keep alive, no pool to
 * exhaust.
 *
 * The tagged template parameterises automatically:
 *
 *   await sql`SELECT * FROM units WHERE org_id = ${orgId}`
 *
 * so the lazy way to write a query is also the injection-safe way. Never build
 * a query by string concatenation; for dynamic sort/filter, whitelist the
 * fragment (see lib/repos/_sort.ts) rather than interpolating user input.
 *
 * Multi-table writes use data-modifying CTEs in a single statement rather than
 * an interactive transaction — one statement is implicitly atomic, and the HTTP
 * client has no round-trip transaction. See lib/repos/convert.ts.
 */
export const sql = neon(process.env.DATABASE_URL!)

/** A row count from an INSERT/UPDATE/DELETE ... RETURNING. */
export type Rows<T> = T[]
