import { getGroup, getGroupExpenses } from '@/lib/api'
import { getMonthSummary, MONTH } from '@/lib/month-summary'
import { baseProcedure } from '@/trpc/init'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

/** One month in a group: totals, top categories and each person's part. */
export const getStatsMonthSummaryProcedure = baseProcedure
  .input(
    z.object({
      groupId: z.string().min(1).max(64),
      month: z.string().regex(MONTH),
    }),
  )
  .query(async ({ input: { groupId, month } }) => {
    const [group, expenses] = await Promise.all([
      getGroup(groupId),
      getGroupExpenses(groupId),
    ])
    if (!group) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Group not found' })
    }
    return getMonthSummary(group.participants, expenses, month)
  })
