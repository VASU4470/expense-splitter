'use client'

import { CategoryIcon } from '@/app/groups/[groupId]/expenses/category-icon'
import { StatBar } from '@/app/groups/[groupId]/stats/stat-bar'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/use-toast'
import { Currency } from '@/lib/currency'
import {
  changeFromPrevious,
  currentMonth,
  MonthSummary as MonthSummaryData,
  monthSummaryText,
} from '@/lib/month-summary'
import { cn, formatCurrency } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageCircle,
  Share2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

type Props = {
  groupId: string
  groupName: string
  currency?: Currency
  participantId?: string
}

/**
 * A month at a glance: what the group spent, how it compares to last month,
 * where it went and each person's part. One month at a time, with arrows.
 */
export function MonthSummary({
  groupId,
  groupName,
  currency,
  participantId,
}: Props) {
  const t = useTranslations('Stats.MonthSummary')
  const locale = useLocale()
  const [month, setMonth] = useState<string | null>(null)
  // The user's local month, known only in the browser.
  useEffect(() => setMonth(currentMonth()), [])
  const today = month ? currentMonth() : null

  const { data } = trpc.groups.stats.monthSummary.useQuery(
    { groupId, month: month ?? '' },
    { enabled: !!month, placeholderData: (previous) => previous },
  )

  const monthName = (m: string) =>
    new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${m}-01T00:00:00Z`))

  const canGoBack = !!data?.firstMonth && !!month && month > data.firstMonth
  const canGoForward = !!month && !!today && month < today

  return (
    <Card className="mb-4" data-testid="month-summary">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle>{t('title')}</CardTitle>
            <CardDescription className="mt-1.5">
              {t('description')}
            </CardDescription>
          </div>
          {data && currency && (
            <ShareSummary
              summary={data}
              groupName={groupName}
              monthName={monthName(data.month)}
              previousMonthName={monthName(data.previousMonth)}
              currency={currency}
            />
          )}
        </div>
        <div className="flex items-center justify-between pt-2">
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('previous')}
            disabled={!canGoBack}
            onClick={() => data && setMonth(data.previousMonth)}
            data-testid="month-previous"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="text-base font-semibold" data-testid="month-name">
            {month ? monthName(month) : <Skeleton className="h-5 w-32" />}
          </div>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('next')}
            disabled={!canGoForward}
            onClick={() => data && setMonth(data.nextMonth)}
            data-testid="month-next"
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {!data || !currency ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : (
          <SummaryBody
            summary={data}
            currency={currency}
            participantId={participantId}
            previousMonthName={monthName(data.previousMonth)}
          />
        )}
      </CardContent>
    </Card>
  )
}

function SummaryBody({
  summary,
  currency,
  participantId,
  previousMonthName,
}: {
  summary: MonthSummaryData
  currency: Currency
  participantId?: string
  previousMonthName: string
}) {
  const t = useTranslations('Stats.MonthSummary')
  const tCategories = useTranslations('Categories')
  const locale = useLocale()
  const money = (amount: number) => formatCurrency(currency, amount, locale)
  const change = changeFromPrevious(summary)
  const me = summary.people.find((p) => p.participantId === participantId)

  if (summary.expenseCount === 0 && summary.settled === 0) {
    return <p className="text-sm text-muted-foreground">{t('empty')}</p>
  }

  const maxCategory = Math.max(...summary.topCategories.map((c) => c.total), 0)

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="text-sm text-muted-foreground">{t('spent')}</div>
        <div
          className="text-3xl font-bold tabular-nums"
          data-testid="month-total"
        >
          {money(summary.total)}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{t('expenses', { count: summary.expenseCount })}</span>
          {change !== null && change !== 0 && (
            <span
              className="flex items-center gap-1"
              data-testid="month-change"
            >
              {change > 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
              {t(change > 0 ? 'more' : 'less', {
                percent: Math.abs(change),
                month: previousMonthName,
              })}
            </span>
          )}
          {summary.repeating > 0 && (
            <span>{t('repeating', { amount: money(summary.repeating) })}</span>
          )}
          {summary.settled > 0 && (
            <span>{t('settled', { amount: money(summary.settled) })}</span>
          )}
        </div>
      </div>

      {me && (
        <div
          className="grid grid-cols-2 gap-3 rounded-[var(--radius)] bg-accent p-3 text-sm"
          data-testid="month-you"
        >
          <div>
            <div className="text-muted-foreground">{t('yourShare')}</div>
            <div className="text-lg font-semibold tabular-nums">
              {money(me.share)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">{t('youPaid')}</div>
            <div className="text-lg font-semibold tabular-nums">
              {money(me.paid)}
            </div>
          </div>
        </div>
      )}

      {summary.topCategories.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="text-sm font-medium">{t('topCategories')}</div>
          {summary.topCategories.map((category, index) => (
            <div key={category.categoryId} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <CategoryIcon
                    category={{
                      id: category.categoryId,
                      grouping: category.grouping,
                      name: category.name,
                    }}
                    className="h-4 w-4 shrink-0 text-muted-foreground"
                  />
                  <span className="truncate">
                    {tCategories(`${category.grouping}.${category.name}`)}
                  </span>
                </div>
                <span className="tabular-nums text-muted-foreground">
                  {money(category.total)}
                </span>
              </div>
              <StatBar
                value={category.total}
                max={maxCategory}
                color={`hsl(var(--chart-${(index % 5) + 1}))`}
              />
            </div>
          ))}
        </div>
      )}

      {summary.people.length > 0 && (
        <div className="flex flex-col">
          <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-b pb-2 text-xs text-muted-foreground">
            <span>{t('person')}</span>
            <span className="text-right">{t('share')}</span>
            <span className="text-right">{t('paid')}</span>
          </div>
          {summary.people.map((person) => (
            <div
              key={person.participantId}
              data-testid="month-person"
              className={cn(
                'grid grid-cols-[1fr_auto_auto] gap-x-4 border-b py-2 text-sm last:border-b-0',
                person.participantId === participantId && 'font-semibold',
              )}
            >
              <span className="truncate">
                {person.participantId === participantId
                  ? t('you', { name: person.name })
                  : person.name}
              </span>
              <span className="text-right tabular-nums">
                {money(person.share)}
              </span>
              <span className="text-right tabular-nums text-muted-foreground">
                {money(person.paid)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ShareSummary({
  summary,
  groupName,
  monthName,
  previousMonthName,
  currency,
}: {
  summary: MonthSummaryData
  groupName: string
  monthName: string
  previousMonthName: string
  currency: Currency
}) {
  const t = useTranslations('Stats.MonthSummary')
  const tCategories = useTranslations('Categories')
  const locale = useLocale()
  const { toast } = useToast()
  const [canShare, setCanShare] = useState(false)
  useEffect(() => setCanShare(!!navigator.share), [])
  if (summary.expenseCount === 0) return null

  const text = monthSummaryText(summary, {
    groupName,
    monthName,
    previousMonthName,
    money: (amount) => formatCurrency(currency, amount, locale),
    categoryName: (c) => tCategories(`${c.grouping}.${c.name}`),
  })

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" data-testid="share-month">
          <Share2 className="mr-1 h-4 w-4" />
          {t('share')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle className="mr-2 h-4 w-4" />
            {t('whatsapp')}
          </a>
        </DropdownMenuItem>
        {canShare && (
          <DropdownMenuItem
            onSelect={() => navigator.share({ text }).catch(() => {})}
          >
            <Share2 className="mr-2 h-4 w-4" />
            {t('shareOther')}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          data-testid="copy-month"
          onSelect={async () => {
            await navigator.clipboard?.writeText(text).catch(() => {})
            toast({ title: t('copied') })
          }}
        >
          <Copy className="mr-2 h-4 w-4" />
          {t('copy')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
