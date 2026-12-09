import { createHash, randomBytes } from 'crypto'
import { prisma } from '@/lib/prisma'
import { randomId } from '@/lib/random'
import { cookies } from 'next/headers'

// Optional email-link sign-in (VAS-13). Tokens and session cookies are random
// secrets; only their SHA-256 hashes are stored, so a database leak can't be
// used to sign in.

export const SESSION_COOKIE = 'session'
/** How long a sign-in link works. */
export const LOGIN_TOKEN_TTL_MS = 15 * 60 * 1000
/** How long a browser stays signed in. */
export const SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000
/** Most sign-in links one address can be sent per TTL window. */
export const MAX_LINKS_PER_WINDOW = 3

export function newToken() {
  return randomBytes(32).toString('base64url')
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

/** Lower-cased and trimmed, or null when it isn't a plausible address. */
export function normaliseEmail(email: string) {
  const value = email.trim().toLowerCase()
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    ? value
    : null
}

/**
 * Create a sign-in token for `email`, or return null when too many were
 * asked for recently.
 */
export async function createLoginToken(email: string, now = new Date()) {
  const since = new Date(now.getTime() - LOGIN_TOKEN_TTL_MS)
  const recent = await prisma.loginToken.count({
    where: { email, createdAt: { gte: since } },
  })
  if (recent >= MAX_LINKS_PER_WINDOW) return null

  // Expired tokens are of no use to anyone: clear them out as we go.
  await prisma.loginToken.deleteMany({ where: { expiresAt: { lt: now } } })

  const token = newToken()
  await prisma.loginToken.create({
    data: {
      tokenHash: hashToken(token),
      email,
      createdAt: now,
      expiresAt: new Date(now.getTime() + LOGIN_TOKEN_TTL_MS),
    },
  })
  return token
}

/**
 * Use up a sign-in token. Returns the session cookie value for a new session,
 * or null when the token is unknown, used or expired.
 */
export async function redeemLoginToken(token: string, now = new Date()) {
  const tokenHash = hashToken(token)
  // deleteMany, not delete: two clicks racing must not both succeed.
  const login = await prisma.loginToken.findUnique({ where: { tokenHash } })
  if (!login) return null
  const { count } = await prisma.loginToken.deleteMany({
    where: { tokenHash },
  })
  if (count !== 1 || login.expiresAt < now) return null

  const user = await prisma.user.upsert({
    where: { email: login.email },
    create: { id: randomId(), email: login.email },
    update: {},
  })
  const sessionToken = newToken()
  await prisma.session.create({
    data: {
      tokenHash: hashToken(sessionToken),
      userId: user.id,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    },
  })
  return { sessionToken, user }
}

/** The signed-in user of this request, or null. */
export async function getCurrentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return null
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  })
  if (!session || session.expiresAt < new Date()) return null
  return session.user
}

export async function setSessionCookie(sessionToken: string) {
  ;(await cookies()).set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  })
}

export async function endSession() {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } })
  }
  store.delete(SESSION_COOKIE)
}
