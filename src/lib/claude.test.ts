import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { askClaudeForJson, getClaudeClient } from './claude'
import { env } from './env'

var mockCreate = jest.fn()

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    beta: { messages: { create: (...args: unknown[]) => mockCreate(...args) } },
  })),
}))

jest.mock('./env', () => ({
  env: {
    ANTHROPIC_API_KEY: undefined as string | undefined,
    CLAUDE_MODEL: undefined as string | undefined,
  },
}))

const mockEnv = env as { ANTHROPIC_API_KEY?: string; CLAUDE_MODEL?: string }

const ask = () =>
  askClaudeForJson({
    content: 'hello',
    jsonSchema: { type: 'object' },
    zodSchema: z.object({ n: z.number() }),
  })

function respondWith(text: string, stop_reason = 'end_turn') {
  mockCreate.mockResolvedValue({
    stop_reason,
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text },
    ],
  })
}

describe('getClaudeClient', () => {
  afterEach(() => {
    delete mockEnv.ANTHROPIC_API_KEY
    jest.mocked(Anthropic).mockClear()
  })

  it('does not construct a client when the module is imported', () => {
    expect(Anthropic).not.toHaveBeenCalled()
  })

  it('throws before talking to the SDK when no API key is set', () => {
    expect(() => getClaudeClient()).toThrow('ANTHROPIC_API_KEY is not set.')
    expect(Anthropic).not.toHaveBeenCalled()
  })

  it('constructs the client on first use when a key is set', () => {
    mockEnv.ANTHROPIC_API_KEY = 'sk-ant-test'
    getClaudeClient()
    expect(Anthropic).toHaveBeenCalledWith({ apiKey: 'sk-ant-test' })
  })
})

describe('askClaudeForJson', () => {
  beforeEach(() => {
    mockEnv.ANTHROPIC_API_KEY = 'sk-ant-test'
    mockCreate.mockReset()
  })
  afterEach(() => {
    delete mockEnv.ANTHROPIC_API_KEY
    delete mockEnv.CLAUDE_MODEL
  })

  it('parses the JSON text Claude returns', async () => {
    respondWith('{"n":3}')
    expect(await ask()).toEqual({ n: 3 })
  })

  it('asks for structured output, low effort and server-side fallbacks', async () => {
    respondWith('{"n":3}')
    await ask()
    const request = mockCreate.mock.calls[0][0]
    expect(request.model).toBe('claude-opus-5-5')
    expect(request.output_config).toEqual({
      effort: 'low',
      format: { type: 'json_schema', schema: { type: 'object' } },
    })
    expect(request.fallbacks).toBe('default')
    expect(request.betas).toEqual(['server-side-fallback-2026-07-01'])
    expect(request.messages).toEqual([{ role: 'user', content: 'hello' }])
  })

  it('uses CLAUDE_MODEL when set', async () => {
    mockEnv.CLAUDE_MODEL = 'claude-sonnet-5-5'
    respondWith('{"n":3}')
    await ask()
    expect(mockCreate.mock.calls[0][0].model).toBe('claude-sonnet-5-5')
  })

  it.each([
    ['a refusal', '{"n":3}', 'refusal'],
    ['text that is not JSON', 'three', 'end_turn'],
    ['JSON of the wrong shape', '{"n":"3"}', 'end_turn'],
    ['an empty answer', '', 'end_turn'],
  ])('returns null for %s', async (_name, text, stopReason) => {
    respondWith(text, stopReason)
    expect(await ask()).toBeNull()
  })
})
