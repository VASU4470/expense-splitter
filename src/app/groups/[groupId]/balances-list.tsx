import { Participant } from '@/generated/prisma/browser'
import { Balances } from '@/lib/balances'
import { Currency } from '@/lib/currency'
import { cn, formatCurrency } from '@/lib/utils'
import { useLocale } from 'next-intl'

type Props = {
  balances: Balances
  participants: Participant[]
  currency: Currency
}

export function BalancesList({ balances, participants, currency }: Props) {
  const locale = useLocale()
  const maxBalance = Math.max(
    ...Object.values(balances).map((b) => Math.abs(b.total)),
  )

  return (
    <div className="text-sm flex flex-col gap-1.5">
      {participants.map((participant) => {
        const balance = balances[participant.id]?.total ?? 0
        const isLeft = balance >= 0
        return (
          <div
            key={participant.id}
            data-testid="balance-row"
            data-participant={participant.name}
            className={cn('flex', isLeft || 'flex-row-reverse')}
          >
            <div
              className={cn('w-1/2 p-2 font-medium', isLeft && 'text-right')}
            >
              {participant.name}
            </div>
            <div className={cn('w-1/2 relative', isLeft || 'text-right')}>
              <div
                className={cn(
                  'amount absolute inset-0 p-2 z-20 font-semibold',
                  balance > 0 && 'text-gain',
                  balance < 0 && 'text-loss',
                )}
              >
                {formatCurrency(currency, balance, locale)}
              </div>
              {balance !== 0 && (
                <div
                  className={cn(
                    'absolute top-0.5 bottom-0.5 z-10',
                    isLeft
                      ? 'bg-gain-soft left-0 rounded-r-full'
                      : 'bg-loss-soft right-0 rounded-l-full',
                  )}
                  style={{
                    width: (Math.abs(balance) / maxBalance) * 100 + '%',
                  }}
                ></div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
