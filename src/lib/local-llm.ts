import type { BetaContentBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import type { z } from 'zod'
import { env } from './env'

/**
 * A small open model the owner runs themselves, through any OpenAI-compatible
 * server (Ollama, llama.cpp's llama-server, vLLM, LM Studio). Free per use and
 * the photo never leaves your own server. Set LOCAL_LLM_URL and
 * LOCAL_LLM_MODEL, for example http://localhost:11434/v1 and qwen2.5vl:3b.
 */
export function isLocalLlmConfigured() {
  return !!env.LOCAL_LLM_URL && !!env.LOCAL_LLM_MODEL
}

type OpenAIContent =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

const MAX_IMAGE_BYTES = 8 * 1024 * 1024

/** Claude-style content blocks to the OpenAI chat format. */
export async function toOpenAIContent(
  content: string | BetaContentBlockParam[],
  fetchImpl: typeof fetch = fetch,
): Promise<string | OpenAIContent[]> {
  if (typeof content === 'string') return content
  const parts: OpenAIContent[] = []
  for (const block of content) {
    if (block.type === 'text') {
      parts.push({ type: 'text', text: block.text })
    } else if (block.type === 'image') {
      const source = block.source
      if (source.type === 'base64') {
        parts.push({
          type: 'image_url',
          image_url: { url: `data:${source.media_type};base64,${source.data}` },
        })
      } else if (source.type === 'url') {
        // Local servers can't always fetch URLs themselves: send the bytes.
        // Callers only pass URLs of images this app uploaded.
        const response = await fetchImpl(source.url)
        if (!response.ok)
          throw new Error(`Image fetch failed: ${response.status}`)
        const bytes = Buffer.from(await response.arrayBuffer())
        if (bytes.length > MAX_IMAGE_BYTES) throw new Error('Image too large')
        const type = response.headers.get('content-type') ?? 'image/jpeg'
        parts.push({
          type: 'image_url',
          image_url: { url: `data:${type};base64,${bytes.toString('base64')}` },
        })
      }
    }
  }
  return parts
}

/** Pull a JSON object out of a reply, tolerating ```json fences. */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  const body = (fenced ? fenced[1] : text).trim()
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start === -1 || end <= start) throw new Error('No JSON in the reply')
  return JSON.parse(body.slice(start, end + 1))
}

/**
 * Ask the local model for JSON matching `jsonSchema`. Returns null when it is
 * not configured, unreachable, or answers something that doesn't parse, so
 * callers fall back.
 */
export async function tryLocalLlmForJson<T>({
  system,
  content,
  jsonSchema,
  zodSchema,
  fetchImpl = fetch,
}: {
  system?: string
  content: string | BetaContentBlockParam[]
  jsonSchema: Record<string, unknown>
  zodSchema: z.ZodType<T>
  fetchImpl?: typeof fetch
}): Promise<T | null> {
  if (!isLocalLlmConfigured()) return null
  try {
    const messages = [
      ...(system ? [{ role: 'system', content: system }] : []),
      {
        role: 'user',
        content: await toOpenAIContent(content, fetchImpl),
      },
      {
        role: 'system',
        content: `Answer with only a JSON object matching this JSON Schema, no other text:\n${JSON.stringify(jsonSchema)}`,
      },
    ]
    const response = await fetchImpl(
      `${env.LOCAL_LLM_URL!.replace(/\/+$/, '')}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(env.LOCAL_LLM_API_KEY
            ? { authorization: `Bearer ${env.LOCAL_LLM_API_KEY}` }
            : {}),
        },
        body: JSON.stringify({
          model: env.LOCAL_LLM_MODEL,
          messages,
          temperature: 0,
          // Constrained decoding where the server supports it (Ollama,
          // llama.cpp, vLLM); the schema in the prompt covers the rest.
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'answer', schema: jsonSchema },
          },
        }),
        signal: AbortSignal.timeout(90_000),
      },
    )
    if (!response.ok) {
      throw new Error(`${response.status} ${await response.text()}`)
    }
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const text = data.choices?.[0]?.message?.content ?? ''
    return zodSchema.parse(extractJson(text))
  } catch (error) {
    console.warn('[local-llm] Request failed, using the fallback:', error)
    return null
  }
}
