import type { SentenceResponse } from '@/lib/quick-entry'
import { extractExpenseFromSentence } from './quick-entry-actions'

// See the note in src/components/expense-form-actions.test.ts on why this is a
// `var` reached through an arrow.
var mockCreate = jest.fn()
var mockFlags = { enableSentenceExtract: true }

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: class {
    beta = {
      messages: { create: (...args: unknown[]) => mockCreate(...args) },
    }
  },
}))
var mockEnv: { ANTHROPIC_API_KEY?: string } = {
  ANTHROPIC_API_KEY: 'sk-ant-test',
}
jest.mock('../../../../lib/env', () => ({
  get env() {
    return mockEnv
  },
}))
jest.mock('../../../../lib/featureFlags', () => ({
  getRuntimeFeatureFlags: async () => mockFlags,
}))
jest.mock('../../../../lib/api', () => ({
  getGroup: async (groupId: string) =>
    groupId === 'g1'
      ? {
          id: 'g1',
          participants: [
            { id: 'p-me', name: 'Vasanth' },
            { id: 'p-ravi', name: 'Ravi' },
            { id: 'p-anu', name: 'Anu' },
            { id: 'p-kiran', name: 'Kiran' },
          ],
        }
      : null,
}))

const ALL = ['p-me', 'p-ravi', 'p-anu', 'p-kiran']

function respondWith(answer: Partial<SentenceResponse> | string | null) {
  const text =
    answer === null
      ? null
      : typeof answer === 'string'
        ? answer
        : JSON.stringify({
            title: '',
            amount: 0,
            payer: '',
            splitMode: 'EVENLY',
            participants: [],
            unknownNames: [],
            guessed: [],
            ...answer,
          })
  mockCreate.mockResolvedValue({
    stop_reason: 'end_turn',
    content: text === null ? [] : [{ type: 'text', text }],
  })
}

const run = (sentence: string, activeUserId: string | null = 'p-me') =>
  extractExpenseFromSentence({ groupId: 'g1', sentence, activeUserId })

const even = (ids: string[]) =>
  ids.map((participantId) => ({ participantId, amount: null }))

beforeEach(() => {
  mockCreate.mockReset()
  mockFlags.enableSentenceExtract = true
})

describe('extractExpenseFromSentence: sample sentences', () => {
  it('1. paid 1240 for dinner with Ravi and Anu: read free, no Claude', async () => {
    expect(await run('paid 1240 for dinner with Ravi and Anu')).toEqual({
      title: 'Dinner',
      amount: 1240,
      paidBy: 'p-me',
      splitMode: 'EVENLY',
      paidFor: even(['p-me', 'p-ravi', 'p-anu']),
      unknownNames: [],
      guessed: [],
      source: 'local',
    })
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('2. Hinglish: maine 500 diye chai ke liye sab ke saath', async () => {
    respondWith({
      title: 'Chai',
      amount: 500,
      payer: 'Vasanth',
      participants: ['Vasanth', 'Ravi', 'Anu', 'Kiran'].map((name) => ({
        name,
        amount: 0,
      })),
    })
    const result = await run('maine 500 diye chai ke liye sab ke saath')
    expect(result.paidBy).toBe('p-me')
    expect(result.amount).toBe(500)
    expect(result.paidFor).toEqual(even(ALL))
    expect(result.guessed).toEqual([])
  })

  it('3. someone else paid: Ravi paid 900 for cab, split with me', async () => {
    respondWith({
      title: 'Cab',
      amount: 900,
      payer: 'ravi', // case differs from the group's "Ravi"
      participants: [
        { name: 'Ravi', amount: 0 },
        { name: 'Vasanth', amount: 0 },
      ],
    })
    const result = await run('Ravi paid 900 for cab, split with me')
    expect(result.paidBy).toBe('p-ravi')
    // Group order, not the order Claude listed them in.
    expect(result.paidFor).toEqual(even(['p-me', 'p-ravi']))
  })

  it('4. uneven amounts: groceries 1000, Anu 600 and Kiran 400', async () => {
    respondWith({
      title: 'Groceries',
      amount: 1000,
      payer: 'Vasanth',
      splitMode: 'BY_AMOUNT',
      participants: [
        { name: 'Anu', amount: 600 },
        { name: 'Kiran', amount: 400 },
      ],
    })
    const result = await run('groceries 1000, Anu owes 600 and Kiran 400')
    expect(result.splitMode).toBe('BY_AMOUNT')
    expect(result.paidFor).toEqual([
      { participantId: 'p-anu', amount: 600 },
      { participantId: 'p-kiran', amount: 400 },
    ])
  })

  it('5. uneven amounts that do not add up fall back to even', async () => {
    respondWith({
      title: 'Groceries',
      amount: 1000,
      payer: 'Vasanth',
      splitMode: 'BY_AMOUNT',
      participants: [
        { name: 'Anu', amount: 600 },
        { name: 'Kiran', amount: 300 },
      ],
    })
    const result = await run('groceries 1000, Anu 600 and Kiran 300')
    expect(result.splitMode).toBe('EVENLY')
    expect(result.paidFor).toEqual(even(['p-anu', 'p-kiran']))
    expect(result.guessed).toContain('splitMode')
  })

  it('6. unknown names are flagged, never added', async () => {
    respondWith({
      title: 'Movie tickets',
      amount: 750,
      payer: 'Vasanth',
      participants: [
        { name: 'Vasanth', amount: 0 },
        { name: 'Priya', amount: 0 }, // Claude broke the rule: not a member
      ],
      unknownNames: ['Arjun'],
    })
    const result = await run('movie tickets 750 with Priya and Arjun')
    expect(result.paidFor).toEqual(even(['p-me']))
    expect(result.unknownNames).toEqual(['Arjun', 'Priya'])
  })

  it('7. unknown payer is flagged and left empty', async () => {
    respondWith({
      title: 'Petrol',
      amount: 2000,
      payer: 'Suresh',
      participants: [{ name: 'Ravi', amount: 0 }],
    })
    const result = await run('Suresh paid 2000 petrol for Ravi')
    expect(result.paidBy).toBeNull()
    expect(result.unknownNames).toContain('Suresh')
    expect(result.guessed).toContain('payer')
  })

  it('8. nobody named: everyone shares, flagged as a guess', async () => {
    respondWith({
      title: 'Electricity bill',
      amount: 3200,
      payer: 'Vasanth',
      participants: [],
      guessed: ['participants'],
    })
    const result = await run('electricity bill 3200')
    expect(result.paidFor).toEqual(even(ALL))
    expect(result.guessed).toEqual(['participants'])
  })

  it('9. no amount in the sentence', async () => {
    respondWith({
      title: 'Lunch',
      amount: 0,
      payer: 'Vasanth',
      participants: [{ name: 'Anu', amount: 0 }],
    })
    const result = await run('lunch with Anu')
    expect(result.amount).toBeNull()
    expect(result.guessed).toContain('amount')
  })

  it('10. Hindi in Devanagari: रवि ने 300 दिए ऑटो के लिए', async () => {
    respondWith({
      title: 'Auto',
      amount: 300,
      payer: 'Ravi',
      participants: [
        { name: 'Ravi', amount: 0 },
        { name: 'Vasanth', amount: 0 },
      ],
      guessed: ['participants'],
    })
    const result = await run('रवि ने 300 दिए ऑटो के लिए')
    expect(result.paidBy).toBe('p-ravi')
    expect(result.guessed).toEqual(['participants'])
  })
})

describe('extractExpenseFromSentence: safety', () => {
  it('sends the member names and the speaker, and keeps the sentence as data', async () => {
    respondWith({ title: 'Dinner', amount: 10, payer: 'Vasanth' })
    await run('dinner 10')
    const request = mockCreate.mock.calls[0][0]
    expect(request.model).toBe('claude-opus-5-5')
    expect(request.output_config.effort).toBe('low')
    expect(request.output_config.format.type).toBe('json_schema')
    expect(request.system).toContain('"Ravi", "Anu", "Kiran"')
    expect(request.system).toContain('The person typing is "Vasanth"')
    expect(request.messages).toEqual([{ role: 'user', content: 'dinner 10' }])
  })

  it('does not name a speaker who is not in the group', async () => {
    respondWith({ title: 'Dinner', amount: 10 })
    await run('I paid 10 for dinner', 'someone-else')
    expect(mockCreate.mock.calls[0][0].system).toContain(
      'The person typing is unknown',
    )
  })

  it('limits the sentence length', async () => {
    respondWith({ title: 'Dinner', amount: 10 })
    await run('x'.repeat(1000))
    expect(mockCreate.mock.calls[0][0].messages[0].content).toHaveLength(300)
  })

  it('falls back to the free reading when Claude refuses, errors or is not set up', async () => {
    mockCreate.mockResolvedValue({ stop_reason: 'refusal', content: [] })
    const refused = await run('lunch with Anu')
    respondWith('not json')
    const malformed = await run('lunch with Anu')
    mockCreate.mockRejectedValue(new Error('credit balance is too low'))
    const failed = await run('lunch with Anu')
    for (const result of [refused, malformed, failed]) {
      expect(result).toMatchObject({
        source: 'local',
        title: 'Lunch',
        amount: null,
        paidFor: even(['p-me', 'p-anu']),
      })
      expect(result.guessed).toContain('amount')
    }
    expect(mockCreate).toHaveBeenCalledTimes(3)

    mockCreate.mockClear()
    mockEnv.ANTHROPIC_API_KEY = undefined
    expect((await run('lunch with Anu')).source).toBe('local')
    expect(mockCreate).not.toHaveBeenCalled()
    mockEnv.ANTHROPIC_API_KEY = 'sk-ant-test'
  })

  it('refuses when the feature is off', async () => {
    mockFlags.enableSentenceExtract = false
    await expect(run('dinner 10')).rejects.toThrow('not enabled')
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('refuses an unknown group or an empty sentence', async () => {
    await expect(
      extractExpenseFromSentence({ groupId: 'nope', sentence: 'dinner 10' }),
    ).rejects.toThrow('Group not found')
    await expect(run('   ')).rejects.toThrow('empty')
    expect(mockCreate).not.toHaveBeenCalled()
  })
})
