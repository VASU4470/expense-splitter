import { extractCategoryFromTitle } from './expense-form-actions'

// `var` and the indirection through an arrow keep the mock reachable if Jest
// evaluation order changes. The Claude client is constructed lazily.
var mockCreate = jest.fn()

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: class {
    beta = {
      messages: { create: (...args: unknown[]) => mockCreate(...args) },
    }
  },
}))
jest.mock('../lib/env', () => ({
  env: {
    ANTHROPIC_API_KEY: 'sk-ant-test',
    CLAUDE_MODEL: 'test-model',
  },
}))
jest.mock('../lib/featureFlags', () => ({
  getRuntimeFeatureFlags: async () => ({ enableCategoryExtract: true }),
}))
jest.mock('../lib/api', () => ({
  getCategories: async () => [
    { id: 0, grouping: 'General', name: 'General' },
    { id: 4, grouping: 'Transport', name: 'Taxi' },
  ],
}))

function respondWith(content: string | null, stop_reason = 'end_turn') {
  mockCreate.mockResolvedValue({
    stop_reason,
    content: content === null ? [] : [{ type: 'text', text: content }],
  })
}

describe('extractCategoryFromTitle', () => {
  beforeEach(() => mockCreate.mockReset())

  it('returns the category the model picked', async () => {
    respondWith(JSON.stringify({ categoryId: 4 }))
    expect(await extractCategoryFromTitle('Taxi to the airport')).toEqual({
      categoryId: 4,
    })
  })

  it('asks the configured model for a JSON schema', async () => {
    respondWith(JSON.stringify({ categoryId: 4 }))
    await extractCategoryFromTitle('Taxi to the airport')

    const request = mockCreate.mock.calls[0][0]
    expect(request.model).toBe('test-model')
    expect(request.output_config.format.type).toBe('json_schema')
    // Sampling parameters are not supported alongside thinking.
    expect(request.temperature).toBeUndefined()
  })

  it('truncates the title before sending it', async () => {
    respondWith(JSON.stringify({ categoryId: 4 }))
    await extractCategoryFromTitle('T'.repeat(100))

    const userMessage = mockCreate.mock.calls[0][0].messages.at(-1)
    expect(userMessage.content).toHaveLength(40)
  })

  // Everything below must degrade to the "General" fallback rather than throw:
  // the response is parsed rather than trusted.
  it.each([
    ['an id that does not exist', JSON.stringify({ categoryId: 9999 })],
    ['a value of the wrong type', JSON.stringify({ categoryId: 'four' })],
    ['a missing field', JSON.stringify({})],
    ['a response that is not JSON', 'Transport'],
    ['an empty response', ''],
  ])('falls back to the first category for %s', async (_name, content) => {
    respondWith(content)
    expect(await extractCategoryFromTitle('Taxi to the airport')).toEqual({
      categoryId: 0,
    })
  })

  it('falls back to the first category when there is no content at all', async () => {
    respondWith(null)
    expect(await extractCategoryFromTitle('Taxi to the airport')).toEqual({
      categoryId: 0,
    })
  })
})
