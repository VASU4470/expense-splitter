import { deleteExpense } from '@/lib/api'
import { getViewer } from '@/lib/viewer'
import { baseProcedure } from '@/trpc/init'
import { z } from 'zod'
import { assertCanManageExpense } from './guard'

export const deleteGroupExpenseProcedure = baseProcedure
  .input(
    z.object({
      expenseId: z.string().min(1),
      groupId: z.string().min(1),
      participantId: z.string().optional(),
    }),
  )
  .mutation(async ({ input: { expenseId, groupId, participantId } }) => {
    await assertCanManageExpense(groupId, expenseId, await getViewer())
    await deleteExpense(groupId, expenseId, participantId)
    return {}
  })
