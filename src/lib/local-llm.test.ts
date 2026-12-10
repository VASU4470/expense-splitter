import { z } from 'zod'
import { env } from './env'
import { extractJson, toOpenAIContent, tryLocalLlmForJson } from './local-llm'

jest.mock('./env', () => ({
  env: {
    LOCAL_LLM_URL: undefined as string | undefined,
    LOCAL_LLM_MODEL: undefined as string | undefined,
    LOCAL_LLM_API_KEY: undefined as string | undefined,
  },
}))
const mockEnv = env as unknown as Record<string, string | undefined>

const schema = z.object({ total: z.number() })
const reply = (content: string, ok = true) =>
  jest.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    text: async () => 'boom',
    json: async () => ({ choices: [{ message: { content } }] }),
  }) as unknown as typeof fetch

beforeEach(() => {
  mockEnv.LOCAL_LLM_URL = 'http://localhost:11434/v1/'
  mockEnv.LOCAL_LLM_MODEL = 'qwen2.5vl:3b'
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('tryLocalLlmForJson', () => {
  it('returns null when not configured', async () => {
    mockEnv.LOCAL_LLM_URL = undefined
    const fetchImpl = reply('{"total": 1}')
    expect(
      await tryLocalLlmForJson({
        content: 'x',
        jsonSchema: {},
        zodSchema: schema,
        fetchImpl,
      }),
    ).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('posts an OpenAI-style request with the photo and parses the answer', async () => {
    const fetchImpl = reply('```json\n{"total": 1240.5}\n```')
    const result = await tryLocalLlmForJson({
      content: [
        {
          type: 'image',
          source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' },
        },
        { type: 'text', text: 'Read this bill' },
      ],
      jsonSchema: { type: 'object' },
      zodSchema: schema,
      fetchImpl,
    })
    expect(result).toEqual({ total: 1240.5 })
    const [url, init] = (fetchImpl as jest.Mock).mock.calls[0]
    expect(url).toBe('http://localhost:11434/v1/chat/completions')
    const body = JSON.parse(init.body) as any
    expect(body.model).toBe('qwen2.5vl:3b')
    expect(body.messages[0].content[0]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/jpeg;base64,AAAA' },
    })
  })

  it('returns null on a server error or an answer of the wrong shape', async () => {
    for (const fetchImpl of [
      reply('', false),
      reply('{"total": "lots"}'),
      reply('sorry'),
    ]) {
      expect(
        await tryLocalLlmForJson({
          content: 'x',
          jsonSchema: {},
          zodSchema: schema,
          fetchImpl,
        }),
      ).toBeNull()
    }
  })
})

describe('toOpenAIContent', () => {
  it('sends an uploaded image URL as bytes', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'image/png' }),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    }) as unknown as typeof fetch
    const parts = await toOpenAIContent(
      [{ type: 'image', source: { type: 'url', url: 'https://bucket/x.png' } }],
      fetchImpl,
    )
    expect(parts).toEqual([
      { type: 'image_url', image_url: { url: 'data:image/png;base64,AQID' } },
    ])
  })
})

describe('extractJson', () => {
  it('finds the object in chatty replies', () => {
    expect(extractJson('Sure! {"a": 1} hope that helps')).toEqual({ a: 1 })
  })
})
