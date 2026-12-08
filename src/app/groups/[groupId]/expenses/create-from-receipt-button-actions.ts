'use server'

import { getCategories } from '@/lib/api'
import { tryClaudeForJson } from '@/lib/claude'
import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import { isAllowedUploadUrl } from '@/lib/uploaded-image-url'
import { formatCategoryForAIPrompt } from '@/lib/utils'
import { z } from 'zod'

// Claude is bound to this shape by structured outputs, but the response is
// still parsed rather than trusted.
const receiptResponseSchema = z.object({
  amount: z.number(),
  categoryId: z.string(),
  date: z.string(),
  title: z.string(),
})

export async function extractExpenseInformationFromImage(imageUrl: string) {
  'use server'

  // Enforce the feature flag server-side: the UI gate only hides the button, it
  // does not prevent the action endpoint from being invoked directly.
  const { enableReceiptExtract } = await getRuntimeFeatureFlags()
  if (!enableReceiptExtract) {
    throw new Error('Receipt extraction is not enabled.')
  }

  // Only extract from images the app itself uploaded. Without this, an arbitrary
  // caller-supplied URL is forwarded to the model, enabling SSRF-via-the-model and
  // unbounded API spend.
  if (!isAllowedUploadUrl(imageUrl)) {
    throw new Error('Invalid image URL.')
  }

  const categories = await getCategories()
  // Null with no Claude (no key or credit): the browser's own reading is used.
  const parsed = await tryClaudeForJson({
    jsonSchema: {
      type: 'object',
      properties: {
        amount: { type: 'number' },
        categoryId: { type: 'string' },
        date: { type: 'string' },
        title: { type: 'string' },
      },
      required: ['amount', 'categoryId', 'date', 'title'],
      additionalProperties: false,
    },
    zodSchema: receiptResponseSchema,
    content: [
      { type: 'image', source: { type: 'url', url: imageUrl } },
      {
        type: 'text',
        text: `This image contains a receipt.
Read the total amount and give it as a plain number, without formatting or currency.
Pick the category for this receipt from these categories and give its ID: ${categories
          .map((category) => formatCategoryForAIPrompt(category))
          .join(', ')}.
Give the expense's date as yyyy-mm-dd.
Give a short title for the expense.`,
      },
    ],
  })

  const amount = Number(parsed?.amount)
  return {
    amount: Number.isFinite(amount) ? amount : null,
    categoryId: parsed?.categoryId ?? null,
    date: parsed?.date ?? null,
    title: parsed?.title ?? null,
  }
}

export type ReceiptExtractedInfo = Awaited<
  ReturnType<typeof extractExpenseInformationFromImage>
>
