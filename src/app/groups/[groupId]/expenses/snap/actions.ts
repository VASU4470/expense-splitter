'use server'

import { getGroup } from '@/lib/api'
import { tryClaudeForJson } from '@/lib/claude'
import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import { parseSentenceLocally } from '@/lib/local-sentence'
import {
  BillInstructionsResult,
  BillPhotoResult,
  buildInstructionsPrompt,
  INSTRUCTIONS_LIMIT,
  instructionsJsonSchema,
  instructionsResponseSchema,
  interpretInstructionsResponse,
  interpretPhotoResponse,
  MAX_ITEMS,
  MAX_PHOTO_DATA_URL_LENGTH,
  PHOTO_PROMPT,
  photoJsonSchema,
  photoResponseSchema,
} from '@/lib/snap-split'

async function assertEnabled() {
  // Enforce the feature flag server-side: the UI gate only hides the feature, it
  // does not prevent the action endpoint from being invoked directly.
  const { enableSnapSplit } = await getRuntimeFeatureFlags()
  if (!enableSnapSplit) throw new Error('Snap and split is not enabled.')
}

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/

/**
 * Read a bill photo for its items and total. The photo comes as a data URL,
 * already shrunk by the browser, so this works without file storage.
 */
export async function readBillPhoto({
  photo,
}: {
  photo: string
}): Promise<BillPhotoResult> {
  'use server'
  await assertEnabled()

  if (photo.length > MAX_PHOTO_DATA_URL_LENGTH) {
    throw new Error('The photo is too large.')
  }
  const match = DATA_URL.exec(photo)
  if (!match) throw new Error('Invalid photo.')
  const [, mediaType, data] = match

  // The browser reads the photo first, for free; this runs only when that
  // was not sure. With no Claude (no key or credit) nothing is read here.
  const parsed = await tryClaudeForJson({
    jsonSchema: photoJsonSchema,
    zodSchema: photoResponseSchema,
    content: [
      {
        type: 'image',
        source: {
          type: 'base64',
          media_type: mediaType as 'image/jpeg' | 'image/png' | 'image/webp',
          data,
        },
      },
      { type: 'text', text: PHOTO_PROMPT },
    ],
  })
  return interpretPhotoResponse(parsed)
}

/**
 * Read what the user said or typed about a bill: who paid, who is in, and who
 * had which item.
 */
export async function readBillInstructions({
  groupId,
  text,
  items,
  merchant,
  activeUserId,
}: {
  groupId: string
  text: string
  items: { name: string; price: number }[]
  merchant?: string
  activeUserId?: string | null
}): Promise<BillInstructionsResult> {
  'use server'
  await assertEnabled()

  const words = text.trim().substring(0, INSTRUCTIONS_LIMIT)
  if (!words) throw new Error('Nothing was said.')
  const billItems = items.slice(0, MAX_ITEMS).map(({ name, price }) => ({
    name: String(name).substring(0, 100),
    price: Number(price) || 0,
  }))

  // Member names come from the database, never from the caller.
  const group = await getGroup(groupId)
  if (!group) throw new Error('Group not found.')
  const participants = group.participants.map(({ id, name }) => ({ id, name }))
  const speaker = participants.find((p) => p.id === activeUserId) ?? null

  // Free first: "I paid, split with Ravi and Anu" needs no AI. Anything that
  // names items, or leaves some out, goes to Claude.
  const local = parseSentenceLocally(words, participants, speaker?.id ?? null)
  const localPeople = local.guessed.includes('participants')
    ? participants.map((p) => p.id)
    : local.paidFor.map((p) => p.participantId)
  const localResult: BillInstructionsResult = {
    title: local.title,
    paidBy: local.guessed.includes('payer') ? null : local.paidBy,
    people: localPeople,
    items: billItems.map(() => ({ selected: true, sharedBy: localPeople })),
    unknownNames: local.unknownNames,
    source: 'local',
  }
  const lower = words.toLocaleLowerCase()
  const namesAnItem = billItems.some((item) =>
    item.name
      .toLocaleLowerCase()
      .split(/[^\p{L}]+/u)
      .some((word) => word.length >= 3 && lower.includes(word)),
  )
  if (
    localResult.paidBy &&
    !local.guessed.includes('participants') &&
    local.unknownNames.length === 0 &&
    !namesAnItem &&
    !/\b(only|just|except|alone|not|leave|without|minus|mine|chhod|nahi)\b/.test(
      lower,
    )
  ) {
    return localResult
  }

  const parsed = await tryClaudeForJson({
    system: buildInstructionsPrompt({
      memberNames: participants.map((p) => p.name),
      speakerName: speaker?.name ?? null,
      items: billItems,
      merchant: String(merchant ?? '').substring(0, 100),
    }),
    content: words,
    jsonSchema: instructionsJsonSchema,
    zodSchema: instructionsResponseSchema,
  })
  // No Claude: the free reading's best guesses, for the user to check.
  if (!parsed) return localResult
  return {
    ...interpretInstructionsResponse(parsed, participants, billItems.length),
    source: 'claude',
  }
}
