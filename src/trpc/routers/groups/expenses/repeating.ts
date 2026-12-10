import { getRepeatingExpenses, stopRepeatingExpense } from '@/lib/api'
import { canManage } from '@/lib/ownership'
import { getViewer } from '@/lib/viewer'
import { baseProcedure, createTRPCRouter } from '@/trpc/init'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { assertCanManageExpense } from './guard'

const groupRef = z.object({ groupId: z.string().min(1).max(64) })

/** Repeating expenses, such as monthly rent: what comes next, and stopping. */
export const repeatingExpensesRouter = createTRPCRouter({
  list: baseProcedure.input(groupRef).query(async ({ input }) => {
    const [expenses, viewer] = await Promise.all([
      getRepeatingExpenses(input.groupId),
      getViewer(),
    ])
    return {
      expenses: expenses.map(
        ({
          createdByUserId,
          createdByDevice,
          recurringExpenseLink,
          ...expense
        }) => ({
          ...expense,
          nextExpenseDate: recurringExpenseLink!.nextExpenseDate,
          anchorDay: recurringExpenseLink!.anchorDay,
          /** Only the person who added it can stop it. */
          canStop: canManage({ createdByUserId, createdByDevice }, viewer),
        }),
      ),
    }
  }),

  stop: baseProcedure
    .input(
      groupRef.extend({
        expenseId: z.string().min(1).max(64),
        participantId: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ input: { groupId, expenseId, participantId } }) => {
      await assertCanManageExpense(groupId, expenseId, await getViewer())
      const stopped = await stopRepeatingExpense(
        groupId,
        expenseId,
        participantId,
      )
      if (!stopped) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'It has already stopped repeating.',
        })
      }
      return { expenseId: stopped.id }
    }),
})
