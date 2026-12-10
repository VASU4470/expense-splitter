import { updateExpense } from '@/lib/api'
import { expenseFormSchema } from '@/lib/schemas'
import { getViewer } from '@/lib/viewer'
import { baseProcedure } from '@/trpc/init'
import { z } from 'zod'
import { assertCanManageExpense } from './guard'

export const updateGroupExpenseProcedure = baseProcedure
  .input(
    z.object({
      expenseId: z.string().min(1),
      groupId: z.string().min(1),
      expenseFormValues: expenseFormSchema,
      participantId: z.string().optional(),
    }),
  )
  .mutation(
    async ({
      input: { expenseId, groupId, expenseFormValues, participantId },
    }) => {
      await assertCanManageExpense(groupId, expenseId, await getViewer())
      const expense = await updateExpense(
        groupId,
        expenseId,
        expenseFormValues,
        participantId,
      )
      return { expenseId: expense.id }
    },
  )
