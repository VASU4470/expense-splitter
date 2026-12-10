'use client'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useToast } from '@/components/ui/use-toast'
import { canRemindAgain, reminderMessage } from '@/lib/reminders'
import { trpc } from '@/trpc/client'
import { BellRing, Copy, MessageCircle, Share2 } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

type Props = {
  groupId: string
  groupName: string
  from: { id: string; name: string }
  to: { id: string; name: string; upiId?: string | null }
  amountText: string
  lastReminder?: { createdAt: Date; emailed: boolean }
}

/** "Remind": nudge someone who owes, by WhatsApp, the share sheet or a copy. */
export function RemindButton({
  groupId,
  groupName,
  from,
  to,
  amountText,
  lastReminder,
}: Props) {
  const t = useTranslations('Balances.Reminders')
  const { toast } = useToast()
  const utils = trpc.useUtils()
  const [canShare, setCanShare] = useState(false)
  const [url, setUrl] = useState('')
  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && !!navigator.share)
    setUrl(`${window.location.origin}/groups/${groupId}/balances`)
  }, [groupId])

  const send = trpc.groups.reminders.send.useMutation({
    onSuccess: ({ reminder, alreadySent }) => {
      utils.groups.reminders.list.invalidate({ groupId })
      if (!alreadySent && reminder.emailed) {
        toast({ title: t('emailed', { name: from.name }) })
      }
    },
  })

  const message = reminderMessage({
    fromName: from.name,
    toName: to.name,
    amountText,
    groupName,
    url,
    upiId: to.upiId,
  })
  // Record it once; the share itself is up to the person.
  const record = () => send.mutate({ groupId, from: from.id, to: to.id })
  const recent = lastReminder && !canRemindAgain(lastReminder.createdAt)

  return (
    <div className="flex flex-col gap-0.5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            variant="outline"
            data-testid="remind-button"
            className="w-fit"
          >
            <BellRing className="w-4 h-4 mr-1" />
            {recent ? t('remindAgain') : t('remind')}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem asChild>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={record}
              data-testid="remind-whatsapp"
            >
              <MessageCircle className="w-4 h-4 mr-2" />
              {t('whatsapp')}
            </a>
          </DropdownMenuItem>
          {canShare && (
            <DropdownMenuItem
              onSelect={async () => {
                try {
                  await navigator.share({ text: message })
                  record()
                } catch {
                  // Cancelled.
                }
              }}
            >
              <Share2 className="w-4 h-4 mr-2" />
              {t('share')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            data-testid="remind-copy"
            onSelect={async () => {
              await navigator.clipboard?.writeText(message).catch(() => {})
              record()
              toast({ title: t('copied') })
            }}
          >
            <Copy className="w-4 h-4 mr-2" />
            {t('copy')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {lastReminder && (
        <span
          className="text-xs text-muted-foreground"
          data-testid="last-reminded"
        >
          <RemindedAgo date={lastReminder.createdAt} />
          {lastReminder.emailed && <> · {t('alsoEmailed')}</>}
        </span>
      )}
    </div>
  )
}

export function RemindedAgo({ date }: { date: Date }) {
  const t = useTranslations('Balances.Reminders')
  const locale = useLocale()
  const [today] = useState(() => startOfDay(new Date()))
  const days = Math.floor((today - startOfDay(new Date(date))) / 86_400_000)
  const when =
    days <= 0
      ? t('today')
      : new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
          -days,
          'day',
        )
  return <>{t('reminded', { when })}</>
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}
