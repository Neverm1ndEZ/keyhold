import { z } from 'zod'

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Enter your email address.')
  .max(254)
  .email('That does not look like an email address.')

/**
 * 10 characters with no composition rules.
 *
 * Length beats character classes: "Password1!" satisfies every classic rule and
 * is in the first page of any wordlist, while a longer passphrase is both
 * stronger and easier to remember. The common-password list catches the handful
 * of long strings people actually reuse.
 */
const COMMON = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
  'qwertyuiop', 'iloveyou', 'letmein123', 'welcome123', 'admin123',
  'abcd1234', 'passw0rd', 'football', 'princess', 'sunshine',
])

export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(200, 'That is too long.')
  .refine((p) => !COMMON.has(p.toLowerCase()), 'That password is too common.')

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name.').max(120),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .regex(/^(\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number.')
    .optional()
    .or(z.literal('')),
  password: passwordSchema,
})

// Login deliberately does NOT apply passwordSchema: an existing password that
// no longer meets current rules must still be able to sign in.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
})

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name.').max(120),
  city: z.string().trim().max(80).optional().or(z.literal('')),
})

export type SignupInput = z.infer<typeof signupSchema>
export type LoginInput = z.infer<typeof loginSchema>
