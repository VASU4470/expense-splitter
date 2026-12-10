import Anthropic from '@anthropic-ai/sdk'
import type { BetaContentBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import type { z } from 'zod'
import { env } from './env'
import { isLocalLlmConfigured, tryLocalLlmForJson } from './local-llm'

export const DEFAULT_CLAUDE_MODEL = 'claude-opus-5-5'

/**
 * Build a Claude client when needed.
 */
export function getClaudeClient() {
  const apiKey = env.ANTHROPIC_API_KEY
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set.')
  }
  return new Anthropic({ apiKey })
}

/**
 * Ask Claude for a JSON object matching `jsonSchema`, and parse it with
 * `zodSchema`. Returns null when Claude refuses, or when the answer does not
 * match the schema: callers treat that as "nothing extracted".
 */
export async function askClaudeForJson<T>({
  system,
  content,
  jsonSchema,
  zodSchema,
}: {
  system?: string
  content: string | BetaContentBlockParam[]
  jsonSchema: Record<string, unknown>
  zodSchema: z.ZodType<T>
}): Promise<T | null> {
  const client = getClaudeClient()
  const response = await client.beta.messages.create({
    model: env.CLAUDE_MODEL ?? DEFAULT_CLAUDE_MODEL,
    max_tokens: 16000,
    // If the model is overloaded, let the API retry on a fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    // These are short extraction tasks: little thinking needed.
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: jsonSchema },
    },
    ...(system ? { system } : {}),
    messages: [{ role: 'user', content }],
  })

  if (response.stop_reason === 'refusal') return null

  const text = response.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
  if (!text) return null
  try {
    return zodSchema.parse(JSON.parse(text))
  } catch {
    return null
  }
}

/** Whether an API key is set, so Claude can be asked at all. */
export function isClaudeConfigured() {
  return !!env.ANTHROPIC_API_KEY
}

/**
 * Ask a model for JSON, never throwing. Your own open model comes first when
 * LOCAL_LLM_URL is set (see lib/local-llm.ts); Claude only when an API key is
 * set. With neither, or on any error, it returns null, so callers fall back
 * to the free reading or the form.
 */
export async function tryClaudeForJson<T>(
  args: Parameters<typeof askClaudeForJson<T>>[0],
): Promise<T | null> {
  if (isLocalLlmConfigured()) {
    const local = await tryLocalLlmForJson(args)
    if (local !== null) return local
  }
  if (!isClaudeConfigured()) return null
  try {
    return await askClaudeForJson(args)
  } catch (error) {
    console.warn('[claude] Request failed, using the fallback:', error)
    return null
  }
}
