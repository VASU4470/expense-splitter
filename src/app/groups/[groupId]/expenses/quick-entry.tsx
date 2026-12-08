'use client'

import { extractExpenseFromSentence } from '@/app/groups/[groupId]/expenses/quick-entry-actions'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Currency } from '@/lib/currency'
import {
  QuickEntryField,
  QuickEntryResult,
  SENTENCE_LIMIT,
} from '@/lib/quick-entry'
import { amountAsMinorUnits, cn, formatCurrency } from '@/lib/utils'
import { AlertTriangle, Check, Loader2, Pencil, Sparkles } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { FormEvent, ReactNode, useState } from 'react'

/**
 * A box at the top of Add expense: type "paid 1240 for dinner with Ravi and
 * Anu", check what was understood, then confirm it or edit it in the form.
 */
export function QuickEntry({
  groupId,
  participants,
  currency,
  activeUserId,
  onEdit,
  onConfirm,
}: {
  groupId: string
  participants: { id: string; name: string }[]
  currency: Currency
  activeUserId: string | null
  /** Fill the form with the result, for the user to change. */
  onEdit: (result: QuickEntryResult) => void
  /** Fill the form with the result and save it. */
  onConfirm: (result: QuickEntryResult) => Promise<void>
}) {
  const t = useTranslations('QuickEntry')
  const locale = useLocale()
  const [sentence, setSentence] = useState('')
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'saving'>(
    'idle',
  )
  const [result, setResult] = useState<QuickEntryResult | null>(null)

  const nameOf = (id: string) =>
    participants.find((p) => p.id === id)?.name ?? '?'
  const money = (amount: number) =>
    formatCurrency(currency, amountAsMinorUnits(amount, currency), locale)

  const understand = async (event: FormEvent) => {
    event.preventDefault()
    if (!sentence.trim()) return
    setState('loading')
    setResult(null)
    try {
      setResult(
        await extractExpenseFromSentence({ groupId, sentence, activeUserId }),
      )
      setState('idle')
    } catch {
      setState('error')
    }
  }

  // Confirm saves straight away, so it needs everything the form requires.
  const canConfirm =
    !!result &&
    result.amount !== null &&
    result.paidBy !== null &&
    result.title !== ''

  return (
    <Card className="mb-4">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="w-4 h-4" />
          {t('title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* Not a nested <form>: this card sits inside the expense form. */}
        <div className="flex gap-2">
          <Input
            aria-label={t('title')}
            className="text-base"
            placeholder={t('placeholder')}
            maxLength={SENTENCE_LIMIT}
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') understand(e)
            }}
          />
          <Button
            type="button"
            variant="secondary"
            disabled={state === 'loading' || !sentence.trim()}
            onClick={understand}
          >
            {state === 'loading' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              t('fill')
            )}
          </Button>
        </div>

        {state === 'error' && (
          <p className="text-sm text-destructive">{t('error')}</p>
        )}

        {result && (
          <div
            className="rounded-md border p-4 flex flex-col gap-3"
            data-testid="quick-entry-check"
          >
            <div className="font-medium">{t('checkTitle')}</div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <Row
                label={t('what')}
                guessed={result.guessed.includes('title')}
                guessLabel={t('guess')}
              >
                {result.title || t('missing')}
              </Row>
              <Row
                label={t('amount')}
                guessed={result.guessed.includes('amount')}
                guessLabel={t('guess')}
              >
                {result.amount !== null ? money(result.amount) : t('missing')}
              </Row>
              <Row
                label={t('paidBy')}
                guessed={result.guessed.includes('payer')}
                guessLabel={t('guess')}
              >
                {result.paidBy ? nameOf(result.paidBy) : t('missing')}
              </Row>
              <Row
                label={t('split')}
                guessed={hasAny(result.guessed, ['participants', 'splitMode'])}
                guessLabel={t('guess')}
              >
                {result.splitMode === 'EVENLY'
                  ? t('evenly', {
                      names: result.paidFor
                        .map((p) => nameOf(p.participantId))
                        .join(', '),
                    })
                  : result.paidFor
                      .map(
                        (p) =>
                          `${nameOf(p.participantId)} ${money(p.amount ?? 0)}`,
                      )
                      .join(', ')}
              </Row>
            </dl>

            {result.unknownNames.length > 0 && (
              <p className="flex gap-2 text-sm text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                {t('unknownNames', { names: result.unknownNames.join(', ') })}
              </p>
            )}

            <div className="flex gap-2">
              <Button
                type="button"
                disabled={!canConfirm || state === 'saving'}
                onClick={async () => {
                  setState('saving')
                  try {
                    await onConfirm(result)
                  } finally {
                    setState('idle')
                  }
                }}
              >
                {state === 'saving' ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 mr-2" />
                )}
                {t('confirm')}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onEdit(result)
                  setResult(null)
                  setSentence('')
                }}
              >
                <Pencil className="w-4 h-4 mr-2" />
                {t('edit')}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function hasAny(guessed: QuickEntryField[], fields: QuickEntryField[]) {
  return fields.some((field) => guessed.includes(field))
}

function Row({
  label,
  guessed,
  guessLabel,
  children,
}: {
  label: string
  guessed: boolean
  guessLabel: string
  children: ReactNode
}) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          guessed &&
            'rounded bg-amber-100 dark:bg-amber-900/40 px-1 -mx-1 w-fit',
        )}
        data-guessed={guessed || undefined}
      >
        {children}
        {guessed && (
          <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
            {guessLabel}
          </span>
        )}
      </dd>
    </>
  )
}
