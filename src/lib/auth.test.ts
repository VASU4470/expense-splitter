import {
  createLoginToken,
  hashToken,
  LOGIN_TOKEN_TTL_MS,
  MAX_LINKS_PER_WINDOW,
  normaliseEmail,
  redeemLoginToken,
} from './auth'

// A small in-memory stand-in for the tables auth.ts uses.
var mockDb = {
  tokens: [] as {
    tokenHash: string
    email: string
    createdAt: Date
    expiresAt: Date
  }[],
  users: [] as { id: string; email: string }[],
  sessions: [] as { tokenHash: string; userId: string; expiresAt: Date }[],
}

let mockId = 0
jest.mock('./random', () => ({ randomId: () => `user-${++mockId}` }))
jest.mock('next/headers', () => ({ cookies: async () => ({}) }))
jest.mock('./prisma', () => ({
  prisma: {
    loginToken: {
      count: async ({ where }: any) =>
        mockDb.tokens.filter(
          (t) => t.email === where.email && t.createdAt >= where.createdAt.gte,
        ).length,
      deleteMany: async ({ where }: any) => {
        const before = mockDb.tokens.length
        mockDb.tokens = mockDb.tokens.filter((t) =>
          where.tokenHash
            ? t.tokenHash !== where.tokenHash
            : !(t.expiresAt < where.expiresAt.lt),
        )
        return { count: before - mockDb.tokens.length }
      },
      create: async ({ data }: any) => mockDb.tokens.push(data),
      findUnique: async ({ where }: any) =>
        mockDb.tokens.find((t) => t.tokenHash === where.tokenHash) ?? null,
    },
    user: {
      upsert: async ({ where, create }: any) => {
        let user = mockDb.users.find((u) => u.email === where.email)
        if (!user) mockDb.users.push((user = create))
        return user
      },
    },
    session: { create: async ({ data }: any) => mockDb.sessions.push(data) },
  },
}))

beforeEach(() => {
  mockDb.tokens = []
  mockDb.users = []
  mockDb.sessions = []
})

describe('normaliseEmail', () => {
  it('lower-cases and trims a plausible address', () => {
    expect(normaliseEmail('  Ravi@Example.COM ')).toBe('ravi@example.com')
  })
  it('rejects what is not an address', () => {
    for (const bad of ['', 'ravi', 'ravi@', '@x.com', 'a b@x.com', 'a@b']) {
      expect(normaliseEmail(bad)).toBeNull()
    }
  })
})

describe('sign-in links', () => {
  const now = new Date('2026-12-08T10:00:00Z')

  it('stores only a hash of the token', async () => {
    const token = await createLoginToken('a@x.com', now)
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(mockDb.tokens).toHaveLength(1)
    expect(mockDb.tokens[0].tokenHash).toBe(hashToken(token!))
    expect(JSON.stringify(mockDb)).not.toContain(token)
  })

  it('limits how many links one address gets', async () => {
    for (let i = 0; i < MAX_LINKS_PER_WINDOW; i++) {
      expect(await createLoginToken('a@x.com', now)).not.toBeNull()
    }
    expect(await createLoginToken('a@x.com', now)).toBeNull()
    expect(await createLoginToken('b@x.com', now)).not.toBeNull()
    const later = new Date(now.getTime() + LOGIN_TOKEN_TTL_MS + 1)
    expect(await createLoginToken('a@x.com', later)).not.toBeNull()
  })

  it('signs in once, creating the user, and never again', async () => {
    const token = (await createLoginToken('a@x.com', now))!
    const result = await redeemLoginToken(token, now)
    expect(result?.user.email).toBe('a@x.com')
    expect(mockDb.sessions).toHaveLength(1)
    expect(mockDb.sessions[0].tokenHash).toBe(hashToken(result!.sessionToken))
    expect(await redeemLoginToken(token, now)).toBeNull()
  })

  it('reuses the account for the same address', async () => {
    const first = await redeemLoginToken(
      (await createLoginToken('a@x.com', now))!,
      now,
    )
    const second = await redeemLoginToken(
      (await createLoginToken('a@x.com', now))!,
      now,
    )
    expect(second?.user.id).toBe(first?.user.id)
    expect(mockDb.users).toHaveLength(1)
  })

  it('refuses an expired or unknown token', async () => {
    const token = (await createLoginToken('a@x.com', now))!
    const later = new Date(now.getTime() + LOGIN_TOKEN_TTL_MS + 1)
    expect(await redeemLoginToken(token, later)).toBeNull()
    expect(await redeemLoginToken('nope', now)).toBeNull()
    expect(mockDb.sessions).toHaveLength(0)
  })
})
