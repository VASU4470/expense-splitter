import { getExpense } from '@/lib/api'
import { canManage, isOwner } from '@/lib/ownership'
import { getViewer } from '@/lib/viewer'
import { baseProcedure } from '@/trpc/init'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

export const getGroupExpenseProcedure = baseProcedure
  .input(z.object({ groupId: z.string().min(1), expenseId: z.string().min(1) }))
  .query(async ({ input: { groupId, expenseId } }) => {
    const expense = await getExpense(groupId, expenseId)
    if (!expense || expense.groupId !== groupId) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Expense not found',
      })
    }
    const viewer = await getViewer()
    // The owner columns stay on the server.
    const { createdByUserId, createdByDevice, ...rest } = expense
    const owned = { createdByUserId, createdByDevice }
    return {
      expense: rest,
      /** Whether this browser (or account) may edit or delete it. */
      canEdit: canManage(owned, viewer),
      /** Whether this browser (or account) added it. */
      isOwner: isOwner(owned, viewer),
      /** True for expenses added before only-the-owner-edits. */
      hasOwner: !!(createdByUserId || createdByDevice),
    }
  })
