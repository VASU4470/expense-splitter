import { RemindButton } from '@/app/groups/[groupId]/remind-button'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import { Participant } from '@/generated/prisma/browser'
import { Reimbursement } from '@/lib/balances'
import { Currency } from '@/lib/currency'
import { upiPayLink } from '@/lib/profile'
import { latestReminder } from '@/lib/reminders'
import { formatCurrency } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import { IndianRupee } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'

type Props = {
  reimbursements: Reimbursement[]
  participants: Participant[]
  currency: Currency
  groupId: string
  groupName: string
}

export function ReimbursementList({
  reimbursements,
  participants,
  currency,
  groupId,
  groupName,
}: Props) {
  const locale = useLocale()
  const t = useTranslations('Balances.Reimbursements')
  const { data: profilesData } = trpc.groups.profiles.useQuery({ groupId })
  const { data: remindersData } = trpc.groups.reminders.list.useQuery({
    groupId,
  })
  const profileOf = (participantId: string) =>
    profilesData?.profiles.find((p) => p.participantId === participantId)
  if (reimbursements.length === 0) {
    return <p className="text-sm pb-6">{t('noImbursements')}</p>
  }

  const getParticipant = (id: string) => participants.find((p) => p.id === id)
  return (
    <div className="text-sm">
      {reimbursements.map((reimbursement, index) => (
        <div
          className="py-3.5 flex justify-between items-start gap-4 border-b last:border-b-0"
          key={index}
          data-testid="reimbursement-row"
          data-from={getParticipant(reimbursement.from)?.name ?? ''}
          data-to={getParticipant(reimbursement.to)?.name ?? ''}
        >
          {/* Who gets the money: their photo, when they have a profile. */}
          <Avatar
            name={getParticipant(reimbursement.to)?.name ?? ''}
            photo={profileOf(reimbursement.to)?.photo}
          />
          <div className="flex flex-1 flex-col gap-1 items-start sm:flex-row sm:items-baseline sm:gap-4">
            <div>
              {t.rich('owes', {
                from: getParticipant(reimbursement.from)?.name ?? '',
                to: getParticipant(reimbursement.to)?.name ?? '',
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </div>
            <Button variant="link" asChild className="-mx-4 -my-3">
              <Link
                href={`/groups/${groupId}/expenses/create?reimbursement=yes&from=${reimbursement.from}&to=${reimbursement.to}&amount=${reimbursement.amount}`}
              >
                {t('markAsPaid')}
              </Link>
            </Button>
            <PayByUpi
              currencyCode={currency.code}
              profile={profileOf(reimbursement.to)}
              toName={getParticipant(reimbursement.to)?.name ?? ''}
              amount={reimbursement.amount}
              amountText={formatCurrency(
                currency,
                reimbursement.amount,
                locale,
              )}
            />
            <RemindButton
              groupId={groupId}
              groupName={groupName}
              from={{
                id: reimbursement.from,
                name: getParticipant(reimbursement.from)?.name ?? '',
              }}
              to={{
                id: reimbursement.to,
                name: getParticipant(reimbursement.to)?.name ?? '',
                upiId:
                  currency.code === 'INR'
                    ? profileOf(reimbursement.to)?.upiId
                    : null,
              }}
              amountText={formatCurrency(
                currency,
                reimbursement.amount,
                locale,
              )}
              lastReminder={latestReminder(
                remindersData?.reminders ?? [],
                reimbursement.from,
                reimbursement.to,
              )}
            />
          </div>
          <div className="amount text-base font-bold whitespace-nowrap">
            {formatCurrency(currency, reimbursement.amount, locale)}
          </div>
        </div>
      ))}
    </div>
  )
}

function PayByUpi({
  currencyCode,
  profile,
  toName,
  amount,
  amountText,
}: {
  currencyCode: string
  profile?: { upiId: string | null; name: string | null; disputed: boolean }
  toName: string
  /** In paise. */
  amount: number
  amountText: string
}) {
  const t = useTranslations('Balances.Reimbursements')
  if (currencyCode !== 'INR' || !profile) return null
  if (profile.disputed) {
    return (
      <p className="text-xs text-muted-foreground">
        {t('disputed', { name: toName })}
      </p>
    )
  }
  if (!profile.upiId) return null
  return (
    <div className="flex flex-col gap-0.5">
      <Button size="sm" asChild data-testid="pay-by-upi">
        <a
          href={upiPayLink({
            upiId: profile.upiId,
            name: profile.name || toName,
            amount: amount / 100,
            note: 'Spliit settle up',
          })}
        >
          <IndianRupee className="w-4 h-4 mr-1" />
          {t('payUpi', { amount: amountText })}
        </a>
      </Button>
      {/* Shown so the payer can check the ID before paying. */}
      <span className="text-xs text-muted-foreground">
        {t('payUpiTo', { upiId: profile.upiId })}
      </span>
    </div>
  )
}
