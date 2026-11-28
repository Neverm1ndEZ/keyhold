import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { neon } from '@neondatabase/serverless'
import { config } from 'dotenv'

config({ path: '.env.local' })

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env.local first.')
  process.exit(1)
}
const sql = neon(url)

/**
 * Split a .sql file into statements.
 *
 * ponytail: strips line comments and splits on semicolons, which is wrong for
 * dollar-quoted bodies ($$ ... $$). schema.sql has no functions or triggers, so
 * this holds. If one is ever added, switch to a real parser or run the file
 * through psql instead.
 */
function statements(file: string): string[] {
  return file
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
}

async function reset() {
  console.log('dropping public schema…')
  await sql.query('DROP SCHEMA public CASCADE')
  await sql.query('CREATE SCHEMA public')
}

async function main() {
  if (process.argv.includes('--reset')) await reset()

  const file = readFileSync(join(import.meta.dirname, 'schema.sql'), 'utf8')
  const stmts = statements(file)

  for (const [i, stmt] of stmts.entries()) {
    try {
      await sql.query(stmt)
    } catch (err) {
      console.error(`\nstatement ${i + 1}/${stmts.length} failed:\n${stmt}\n`)
      throw err
    }
  }
  console.log(`applied ${stmts.length} statements`)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
