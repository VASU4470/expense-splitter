import { canManage, type Viewer } from '@/lib/ownership'
import { prisma } from '@/lib/prisma'
import { TRPCError } from '@trpc/server'

/**
 * Throw unless the viewer may edit or delete this expense: only the person
 * who added it can (others leave a comment instead).
 */
export async function assertCanManageExpense(
  groupId: string,
  expenseId: string,
  viewer: Viewer,
) {
  const expense = await prisma.expense.findFirst({
    where: { id: expenseId, groupId },
    select: { createdByUserId: true, createdByDevice: true },
  })
  if (!expense) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Expense not found' })
  }
  if (!canManage(expense, viewer)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message:
        'Only the person who added this can change it. Leave a comment instead.',
    })
  }
}
