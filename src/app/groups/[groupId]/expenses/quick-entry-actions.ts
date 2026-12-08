'use server'

import { getGroup } from '@/lib/api'
import { askClaudeForJson } from '@/lib/claude'
import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import {
  buildSystemPrompt,
  interpretSentenceResponse,
  QuickEntryResult,
  SENTENCE_LIMIT,
  sentenceJsonSchema,
  sentenceResponseSchema,
} from '@/lib/quick-entry'

/**
 * Turn a typed sentence such as "paid 1240 for dinner with Ravi and Anu" into
 * a filled-in expense for the group.
 */
export async function extractExpenseFromSentence({
  groupId,
  sentence,
  activeUserId,
}: {
  groupId: string
  sentence: string
  activeUserId?: string | null
}): Promise<QuickEntryResult> {
  'use server'

  // Enforce the feature flag server-side: the UI gate only hides the feature, it
  // does not prevent the action endpoint from being invoked directly.
  const { enableSentenceExtract } = await getRuntimeFeatureFlags()
  if (!enableSentenceExtract) {
    throw new Error('Typed-sentence entry is not enabled.')
  }

  const text = sentence.trim().substring(0, SENTENCE_LIMIT)
  if (!text) throw new Error('The sentence is empty.')

  // Member names come from the database, never from the caller.
  const group = await getGroup(groupId)
  if (!group) throw new Error('Group not found.')
  const participants = group.participants.map(({ id, name }) => ({ id, name }))
  const speaker = participants.find((p) => p.id === activeUserId) ?? null

  const parsed = await askClaudeForJson({
    system: buildSystemPrompt(
      participants.map((p) => p.name),
      speaker?.name ?? null,
    ),
    content: text,
    jsonSchema: sentenceJsonSchema,
    zodSchema: sentenceResponseSchema,
  })

  return interpretSentenceResponse(parsed, participants)
}
