'use client'

import { ActiveUserModal } from '@/app/groups/[groupId]/expenses/active-user-modal'
import { CreateFromReceiptButton } from '@/app/groups/[groupId]/expenses/create-from-receipt-button'
import { ExpenseList } from '@/app/groups/[groupId]/expenses/expense-list'
import { RepeatingExpenses } from '@/app/groups/[groupId]/expenses/repeating-expenses'
import ExportButton from '@/app/groups/[groupId]/export-button'
import { ReminderBanner } from '@/app/groups/[groupId]/reminder-banner'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { TrackPage } from '@/lib/analytics/track-page'
import { Camera, Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useCurrentGroup } from '../current-group-context'

export default function GroupExpensesPageClient({
  enableReceiptExtract,
  enableSnapSplit,
}: {
  enableReceiptExtract: boolean
  enableSnapSplit: boolean
}) {
  const t = useTranslations('Expenses')
  const { groupId } = useCurrentGroup()

  return (
    <>
      <TrackPage path={`/groups/${groupId}/expenses`} />
      <ReminderBanner />
      <RepeatingExpenses />
      <Card className="mb-4 rounded-none -mx-4 border-x-0 sm:border-x sm:rounded-[var(--radius)] sm:mx-0">
        <CardHeader className="p-4 sm:p-6 gap-4 space-y-0">
          <div>
            <CardTitle className="text-2xl">{t('title')}</CardTitle>
            <CardDescription className="mt-1">
              {t('description')}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild className="flex-1 sm:flex-none">
              <Link href={`/groups/${groupId}/expenses/create`}>
                <Plus className="w-4 h-4 mr-1.5" />
                {t('create')}
              </Link>
            </Button>
            {enableSnapSplit && (
              <Button asChild variant="secondary" className="px-3 sm:px-4">
                <Link
                  href={`/groups/${groupId}/expenses/snap`}
                  aria-label={t('snapAndSplitShort')}
                >
                  <Camera className="w-4 h-4 sm:mr-1.5" />
                  <span className="hidden sm:inline">
                    {t('snapAndSplitShort')}
                  </span>
                </Link>
              </Button>
            )}
            {enableReceiptExtract && <CreateFromReceiptButton />}
            <ExportButton groupId={groupId} />
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-2 pb-4 sm:pb-6 flex flex-col gap-4 relative">
          <ExpenseList />
        </CardContent>
      </Card>

      <ActiveUserModal groupId={groupId} />
    </>
  )
}
