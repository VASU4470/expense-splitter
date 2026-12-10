'use client'

import { useCurrentGroup } from '@/app/groups/[groupId]/current-group-context'
import { RemindedAgo } from '@/app/groups/[groupId]/remind-button'
import { Button } from '@/components/ui/button'
import { useActiveUser } from '@/lib/hooks'
import { upiPayLink } from '@/lib/profile'
import { remindersFor } from '@/lib/reminders'
import { formatCurrency, getCurrencyFromGroup } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import { BellRing, IndianRupee, X } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useState } from 'react'

const dismissedKey = (groupId: string) => `${groupId}-dismissedReminders`

/**
 * Shown to the person who owes when someone reminded them, until they settle
 * up or close it.
 */
export function ReminderBanner() {
  const t = useTranslations('Balances.Reminders')
  const locale = useLocale()
  const { groupId, group } = useCurrentGroup()
  const activeUser = useActiveUser(groupId)
  const [dismissed, setDismissed] = useState<string[]>([])
  useEffect(() => {
    try {
      setDismissed(
        JSON.parse(
          localStorage.getItem(dismissedKey(groupId)) ?? '[]',
        ) as string[],
      )
    } catch {}
  }, [groupId])

  const participantId =
    activeUser && activeUser !== 'None' ? activeUser : undefined
  const { data: remindersData } = trpc.groups.reminders.list.useQuery(
    { groupId },
    { enabled: !!participantId },
  )
  const { data: balancesData } = trpc.groups.balances.list.useQuery(
    { groupId },
    { enabled: !!participantId && !!remindersData?.reminders.length },
  )
  const { data: profilesData } = trpc.groups.profiles.useQuery(
    { groupId },
    { enabled: !!participantId && !!remindersData?.reminders.length },
  )

  if (!participantId || !group || !remindersData || !balancesData) return null
  const currency = getCurrencyFromGroup(group)
  const shown = remindersFor(
    participantId,
    remindersData.reminders,
    balancesData.reimbursements,
  ).filter((reminder) => !dismissed.includes(reminder.id))
  if (shown.length === 0) return null

  const nameOf = (id: string) =>
    group.participants.find((p) => p.id === id)?.name ?? ''

  return (
    <div className="mb-4 flex flex-col gap-2">
      {shown.map((reminder) => {
        const toName = nameOf(reminder.toParticipantId)
        const amountText = formatCurrency(currency, reminder.owed, locale)
        const profile = profilesData?.profiles.find(
          (p) => p.participantId === reminder.toParticipantId,
        )
        return (
          <div
            key={reminder.id}
            data-testid="reminder-banner"
            className="flex items-start gap-3 rounded-[var(--radius)] border border-primary/40 bg-accent p-4 text-sm"
          >
            <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="flex flex-1 flex-col gap-2">
              <div>
                <div className="font-semibold">
                  {t('bannerTitle', { name: toName, amount: amountText })}
                </div>
                <div className="text-xs text-muted-foreground">
                  <RemindedAgo date={reminder.createdAt} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {currency.code === 'INR' && profile?.upiId && (
                  <Button size="sm" asChild>
                    <a
                      href={upiPayLink({
                        upiId: profile.upiId,
                        name: profile.name || toName,
                        amount: reminder.owed / 100,
                        note: 'Spliit settle up',
                      })}
                    >
                      <IndianRupee className="mr-1 h-4 w-4" />
                      {t('payUpi', { amount: amountText })}
                    </a>
                  </Button>
                )}
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/groups/${groupId}/balances`}>
                    {t('settleUp')}
                  </Link>
                </Button>
              </div>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="-m-2 h-8 w-8"
              aria-label={t('dismiss')}
              onClick={() => {
                const next = [...dismissed, reminder.id]
                setDismissed(next)
                localStorage.setItem(
                  dismissedKey(groupId),
                  JSON.stringify(next.slice(-50)),
                )
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )
      })}
    </div>
  )
}
