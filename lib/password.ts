import {
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>

// OWASP-recommended scrypt parameters (N=2^14, r=8, p=1).
const N = 16384
const R = 8
const P = 1
const KEYLEN = 64
const MAXMEM = 64 * 1024 * 1024 // 128 * N * r is ~16MB; leave headroom.

/**
 * Password hashing via node:crypto scrypt — no dependency, memory-hard, and
 * verified with a constant-time comparison.
 *
 * Format: scrypt$N$r$p$salt$key   (salt and key base64url)
 * Storing the parameters alongside the hash means they can be raised later
 * without invalidating existing passwords.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password.normalize('NFKC'), salt, KEYLEN, {
    N,
    r: R,
    p: P,
    maxmem: MAXMEM,
  })
  return [
    'scrypt',
    N,
    R,
    P,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$')
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false

  const [, n, r, p, saltB64, keyB64] = parts
  const salt = Buffer.from(saltB64, 'base64url')
  const expected = Buffer.from(keyB64, 'base64url')
  if (expected.length === 0) return false

  const actual = await scrypt(
    password.normalize('NFKC'),
    salt,
    expected.length,
    { N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM },
  )
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/**
 * A throwaway hash verified against when no user matches the submitted email.
 *
 * Without this, a login for an unknown address returns noticeably faster than
 * one for a known address, which leaks whether an account exists. Burning the
 * same scrypt work on a dummy keeps the two paths indistinguishable.
 */
let dummy: Promise<string> | null = null
export function dummyHash(): Promise<string> {
  dummy ??= hashPassword(randomBytes(32).toString('hex'))
  return dummy
}
