'use client'

import { ActiveUserBalance } from '@/app/groups/[groupId]/expenses/active-user-balance'
import { CategoryIcon } from '@/app/groups/[groupId]/expenses/category-icon'
import { DocumentsCount } from '@/app/groups/[groupId]/expenses/documents-count'
import { Button } from '@/components/ui/button'
import { Locale } from '@/i18n/request'
import { getGroupExpenses } from '@/lib/api'
import { Currency, getCurrency } from '@/lib/currency'
import { cn, formatCurrency, formatDateOnly } from '@/lib/utils'
import { ChevronRight, MessageSquare, Repeat } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Fragment } from 'react'

type Expense = Awaited<ReturnType<typeof getGroupExpenses>>[number]

function Participants({
  expense,
  participantCount,
}: {
  expense: Expense
  participantCount: number
}) {
  const t = useTranslations('ExpenseCard')
  const key = expense.amount > 0 ? 'paidBy' : 'receivedBy'
  const paidFor =
    expense.paidFor.length == participantCount && participantCount >= 4 ? (
      <strong>{t('everyone')}</strong>
    ) : (
      expense.paidFor.map((paidFor, index) => (
        <Fragment key={index}>
          {index !== 0 && <>, </>}
          <strong>{paidFor.participant.name}</strong>
        </Fragment>
      ))
    )

  const participants = t.rich(key, {
    strong: (chunks) => <strong>{chunks}</strong>,
    paidBy: expense.paidBy.name,
    paidFor: () => paidFor,
    forCount: expense.paidFor.length,
  })
  return <>{participants}</>
}

type Props = {
  expense: Expense
  currency: Currency
  groupId: string
  participantCount: number
}

export function ExpenseCard({
  expense,
  currency,
  groupId,
  participantCount,
}: Props) {
  const router = useRouter()
  const locale = useLocale() as Locale
  const t = useTranslations('ExpenseCard')

  const originalAmount =
    expense.originalAmount != null &&
    expense.originalCurrency &&
    expense.originalCurrency !== currency.code
      ? formatCurrency(
          getCurrency(expense.originalCurrency, locale),
          expense.originalAmount,
          locale,
        )
      : null

  return (
    <div
      key={expense.id}
      data-testid="expense-card"
      data-expense-id={expense.id}
      className={cn(
        'flex justify-between sm:mx-3 px-4 sm:rounded-xl sm:pr-2 sm:pl-3 py-3.5 text-sm cursor-pointer hover:bg-muted gap-3 items-start',
        expense.isReimbursement && 'italic',
      )}
      onClick={() => {
        router.push(`/groups/${groupId}/expenses/${expense.id}/edit`)
      }}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent">
        <CategoryIcon
          category={expense.category}
          className="w-[18px] h-[18px]"
        />
      </span>
      <div className="flex-1">
        <div
          className={cn(
            'mb-0.5 text-[15px] font-semibold',
            expense.isReimbursement && 'italic font-normal',
          )}
        >
          {expense.title}
        </div>
        <div className="text-xs text-muted-foreground">
          <Participants expense={expense} participantCount={participantCount} />
        </div>
        <div className="text-xs text-muted-foreground">
          <ActiveUserBalance {...{ groupId, currency, expense }} />
        </div>
      </div>
      <div className="flex flex-col items-end gap-0.5 self-stretch">
        <div
          className={cn(
            'amount text-base whitespace-nowrap',
            expense.isReimbursement ? 'italic' : 'font-bold',
          )}
        >
          {formatCurrency(currency, expense.amount, locale)}
        </div>
        {originalAmount && (
          <div className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
            {originalAmount}
          </div>
        )}
        <div className="text-xs text-muted-foreground">
          <DocumentsCount count={expense._count.documents} />
        </div>
        {expense._count.comments > 0 && (
          <div
            className="flex items-center gap-1 text-xs font-medium text-primary-foreground bg-primary rounded-full px-2 py-0.5"
            data-testid="expense-open-comments"
            title={t('openComments', { count: expense._count.comments })}
          >
            <MessageSquare className="w-3 h-3" />
            <span className="sr-only">
              {t('openComments', { count: expense._count.comments })}
            </span>
            <span aria-hidden>{expense._count.comments}</span>
          </div>
        )}
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          {expense.recurrenceRule && expense.recurrenceRule !== 'NONE' && (
            <Repeat
              className="h-3 w-3"
              aria-label={t('repeats')}
              data-testid="expense-repeats"
            />
          )}
          {formatDateOnly(expense.expenseDate, locale, { dateStyle: 'medium' })}
        </div>
      </div>
      <Button
        size="icon"
        variant="link"
        className="self-center hidden sm:flex"
        asChild
      >
        <Link href={`/groups/${groupId}/expenses/${expense.id}/edit`}>
          <ChevronRight className="w-4 h-4" />
        </Link>
      </Button>
    </div>
  )
}
