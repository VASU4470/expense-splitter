'use client'

import { useCurrentGroup } from '@/app/groups/[groupId]/current-group-context'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useToast } from '@/components/ui/use-toast'
import { Locale } from '@/i18n/request'
import { useActiveUser } from '@/lib/hooks'
import {
  formatCurrency,
  formatDateOnly,
  getCurrencyFromGroup,
} from '@/lib/utils'
import { trpc } from '@/trpc/client'
import { Repeat } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useState } from 'react'

/**
 * The group's repeating expenses, such as rent: how often, when the next one
 * is added, and a way for the person who added it to stop it.
 */
export function RepeatingExpenses() {
  const t = useTranslations('Repeating')
  const locale = useLocale() as Locale
  const { groupId, group } = useCurrentGroup()
  const { data } = trpc.groups.expenses.repeating.list.useQuery({ groupId })

  if (!group || !data || data.expenses.length === 0) return null
  const currency = getCurrencyFromGroup(group)

  return (
    <Card className="mb-4" data-testid="repeating-expenses">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Repeat className="h-5 w-5" />
          {t('title')}
        </CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col">
        {data.expenses.map((expense) => (
          <div
            key={expense.id}
            data-testid="repeating-row"
            className="flex items-start justify-between gap-3 border-b py-3 text-sm last:border-b-0"
          >
            <div className="flex flex-1 flex-col gap-0.5">
              <Link
                href={`/groups/${groupId}/expenses/${expense.id}/edit`}
                className="font-semibold hover:underline"
              >
                {expense.title}
              </Link>
              <span className="text-xs text-muted-foreground">
                {t(`every.${expense.recurrenceRule ?? 'MONTHLY'}`, {
                  day: expense.anchorDay ?? 1,
                })}{' '}
                · {t('paidBy', { name: expense.paidBy.name })}
              </span>
              <span className="text-xs text-muted-foreground">
                {t('next', {
                  date: formatDateOnly(expense.nextExpenseDate, locale, {
                    dateStyle: 'medium',
                  }),
                })}
              </span>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="whitespace-nowrap text-base font-bold">
                {formatCurrency(currency, expense.amount, locale)}
              </span>
              {expense.canStop ? (
                <StopButton groupId={groupId} expenseId={expense.id} />
              ) : (
                <span className="text-xs text-muted-foreground">
                  {t('onlyOwner')}
                </span>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function StopButton({
  groupId,
  expenseId,
}: {
  groupId: string
  expenseId: string
}) {
  const t = useTranslations('Repeating')
  const { toast } = useToast()
  const utils = trpc.useUtils()
  const activeUser = useActiveUser(groupId)
  const [confirming, setConfirming] = useState(false)
  const stop = trpc.groups.expenses.repeating.stop.useMutation({
    onSuccess: () => {
      utils.groups.expenses.invalidate()
      utils.groups.stats.invalidate()
      toast({ title: t('stopped') })
    },
    onError: (error) => toast({ title: error.message, variant: 'destructive' }),
  })

  if (!confirming) {
    return (
      <Button
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs"
        onClick={() => setConfirming(true)}
        data-testid="stop-repeating"
      >
        {t('stop')}
      </Button>
    )
  }
  return (
    <div className="flex items-center gap-1">
      <Button
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs"
        onClick={() => setConfirming(false)}
      >
        {t('keep')}
      </Button>
      <Button
        size="sm"
        variant="destructive"
        className="h-7 px-2 text-xs"
        disabled={stop.isPending}
        data-testid="confirm-stop-repeating"
        onClick={() =>
          stop.mutate({
            groupId,
            expenseId,
            participantId:
              activeUser && activeUser !== 'None' ? activeUser : undefined,
          })
        }
      >
        {t('confirmStop')}
      </Button>
    </div>
  )
}
