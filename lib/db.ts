import 'server-only'

import { neon, type NeonQueryFunction } from '@neondatabase/serverless'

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
 * a query by string concatenation; where a filter or sort has to be dynamic,
 * whitelist the fragment and keep every value in a placeholder.
 *
 * Multi-table writes use data-modifying CTEs in a single statement rather than
 * an interactive transaction — one statement is implicitly atomic, and the HTTP
 * client has no round-trip transaction. See lib/repos/bridges.ts.
 *
 * The connection is created on first use rather than at module load. ES imports
 * are hoisted, so a script that calls dotenv's config() at the top of its own
 * file still runs it *after* this module is evaluated — reading the env eagerly
 * here meant every script saw an undefined DATABASE_URL.
 */
let client: NeonQueryFunction<false, false> | null = null

function connect(): NeonQueryFunction<false, false> {
  if (!client) {
    const url = process.env.DATABASE_URL
    if (!url) {
      throw new Error(
        'DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.',
      )
    }
    client = neon(url)
  }
  return client
}

export const sql = new Proxy(
  (() => {}) as unknown as NeonQueryFunction<false, false>,
  {
    apply(_target, _thisArg, args: unknown[]) {
      return (connect() as unknown as (...a: unknown[]) => unknown)(...args)
    },
    get(_target, prop) {
      // Symbol lookups are introspection — `await`, string coercion, devtools.
      // Connecting for those would open a database handle because something
      // merely looked at this object.
      if (typeof prop === 'symbol') return undefined
      return (connect() as unknown as Record<string, unknown>)[prop]
    },
  },
)
