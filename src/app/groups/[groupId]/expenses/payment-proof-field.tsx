'use client'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useToast } from '@/components/ui/use-toast'
import { PAYMENT_PROOF_MAX } from '@/lib/schemas'
import { shrinkImageToDataUrl } from '@/lib/shrink-image'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'

/**
 * A screenshot of the UPI or bank payment, kept with the settlement so the
 * group can see the money moved. Stored with the expense, so it works
 * without file storage.
 */
export function PaymentProofField({
  value,
  onChange,
  readOnly = false,
}: {
  value: string | null | undefined
  onChange: (value: string | null) => void
  readOnly?: boolean
}) {
  const t = useTranslations('PaymentProof')
  const { toast } = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  if (readOnly && !value) return null

  return (
    <Card className="mt-4" data-testid="payment-proof">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        {!readOnly && <CardDescription>{t('description')}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {value && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt={t('alt')}
            data-testid="payment-proof-image"
            className="max-h-96 w-auto self-start rounded-xl border object-contain"
          />
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          data-testid="payment-proof-input"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            setBusy(true)
            try {
              onChange(
                await shrinkImageToDataUrl(file, {
                  maxSide: 1280,
                  maxLength: PAYMENT_PROOF_MAX,
                }),
              )
            } catch {
              toast({ title: t('failed'), variant: 'destructive' })
            } finally {
              setBusy(false)
            }
          }}
        />
        <div className={readOnly ? 'hidden' : 'flex gap-2'}>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <ImagePlus className="w-4 h-4 mr-2" />
            )}
            {value ? t('replace') : t('add')}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => onChange(null)}
            >
              <Trash2 className="w-4 h-4 mr-2" />
              {t('remove')}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
