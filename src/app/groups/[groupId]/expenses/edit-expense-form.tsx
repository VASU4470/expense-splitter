'use client'

import { ExpenseComments } from '@/app/groups/[groupId]/expenses/expense-comments'
import { RuntimeFeatureFlags } from '@/lib/featureFlags'
import { trpc } from '@/trpc/client'
import { Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { ExpenseForm } from './expense-form'

export function EditExpenseForm({
  groupId,
  expenseId,
  runtimeFeatureFlags,
}: {
  groupId: string
  expenseId: string
  runtimeFeatureFlags: RuntimeFeatureFlags
}) {
  const t = useTranslations('ExpenseOwner')
  const { data: groupData } = trpc.groups.get.useQuery({ groupId })
  const group = groupData?.group

  const { data: categoriesData } = trpc.categories.list.useQuery()
  const categories = categoriesData?.categories

  const { data: expenseData } = trpc.groups.expenses.get.useQuery({
    groupId,
    expenseId,
  })
  const expense = expenseData?.expense

  const { mutateAsync: updateExpenseMutateAsync } =
    trpc.groups.expenses.update.useMutation()
  const { mutateAsync: deleteExpenseMutateAsync } =
    trpc.groups.expenses.delete.useMutation()

  const utils = trpc.useUtils()
  const router = useRouter()

  if (!group || !categories || !expense || !expenseData) return null

  const canEdit = expenseData.canEdit
  const isSettlement = expense.isReimbursement
  const addedBy =
    group.participants.find((p) => p.id === expense.createdByParticipantId)
      ?.name ?? t('someone')

  return (
    <>
      {expenseData.hasOwner && (
        <div
          data-testid="expense-owner-note"
          className="mb-4 flex items-start gap-3 rounded-xl border bg-muted/60 p-3 text-sm"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p>
            {expenseData.isOwner
              ? t(isSettlement ? 'youSettlement' : 'you')
              : t(isSettlement ? 'othersSettlement' : 'others', {
                  name: addedBy,
                })}
          </p>
        </div>
      )}
      <ExpenseForm
        group={group}
        expense={expense}
        categories={categories}
        readOnly={!canEdit}
        onSubmit={async (expenseFormValues, participantId) => {
          await updateExpenseMutateAsync({
            expenseId,
            groupId,
            expenseFormValues,
            participantId,
          })
          utils.groups.expenses.invalidate()
          utils.groups.stats.invalidate()
          router.push(`/groups/${group.id}`)
        }}
        onDelete={
          canEdit
            ? async (participantId) => {
                await deleteExpenseMutateAsync({
                  expenseId,
                  groupId,
                  participantId,
                })
                utils.groups.expenses.invalidate()
                utils.groups.stats.invalidate()
                router.push(`/groups/${group.id}`)
              }
            : undefined
        }
        runtimeFeatureFlags={runtimeFeatureFlags}
      />
      <ExpenseComments
        groupId={groupId}
        expenseId={expenseId}
        isSettlement={isSettlement}
        participants={group.participants}
      />
    </>
  )
}
