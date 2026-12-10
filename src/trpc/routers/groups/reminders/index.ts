import { getGroup, getGroupExpenses } from '@/lib/api'
import { getBalances, getSuggestedReimbursements } from '@/lib/balances'
import { sendReminderEmail } from '@/lib/email'
import { effectiveBaseUrl } from '@/lib/env'
import { ownerFields } from '@/lib/ownership'
import { prisma } from '@/lib/prisma'
import { randomId } from '@/lib/random'
import {
  canRemindAgain,
  latestReminder,
  REMINDER_SHOWN_FOR_MS,
  reminderMessage,
} from '@/lib/reminders'
import { formatCurrency, getCurrencyFromGroup } from '@/lib/utils'
import { getViewer } from '@/lib/viewer'
import { baseProcedure, createTRPCRouter } from '@/trpc/init'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

const groupRef = z.object({ groupId: z.string().min(1).max(64) })

async function recentReminders(groupId: string) {
  return prisma.balanceReminder.findMany({
    where: {
      groupId,
      createdAt: { gte: new Date(Date.now() - REMINDER_SHOWN_FOR_MS) },
    },
    select: {
      id: true,
      fromParticipantId: true,
      toParticipantId: true,
      amount: true,
      emailed: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  })
}

/**
 * Reminders for unpaid balances. Anyone in the group can nudge someone who
 * owes, at most once a day per debt. The person who owes sees it when they
 * next open the group, and gets an email when they signed in and said which
 * member they are.
 */
export const remindersRouter = createTRPCRouter({
  list: baseProcedure.input(groupRef).query(async ({ input }) => ({
    reminders: await recentReminders(input.groupId),
  })),

  send: baseProcedure
    .input(
      groupRef.extend({
        from: z.string().min(1).max(64),
        to: z.string().min(1).max(64),
      }),
    )
    .mutation(async ({ input: { groupId, from, to } }) => {
      const viewer = await getViewer()
      if (!viewer.device && !viewer.userId) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: 'Reload the page and try again.',
        })
      }
      const group = await getGroup(groupId)
      if (!group) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Group not found' })
      }
      // Only remind of a debt the balances actually show, for what they show.
      const reimbursements = getSuggestedReimbursements(
        getBalances(await getGroupExpenses(groupId)),
      )
      const debt = reimbursements.find((r) => r.from === from && r.to === to)
      if (!debt) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'They don’t owe anything any more.',
        })
      }

      const last = latestReminder(await recentReminders(groupId), from, to)
      if (last && !canRemindAgain(last.createdAt)) {
        return { reminder: last, alreadySent: true }
      }

      const reminder = await prisma.balanceReminder.create({
        data: {
          id: randomId(),
          groupId,
          fromParticipantId: from,
          toParticipantId: to,
          amount: debt.amount,
          ...ownerFields(viewer),
        },
        select: {
          id: true,
          fromParticipantId: true,
          toParticipantId: true,
          amount: true,
          emailed: true,
          createdAt: true,
        },
      })

      // Email them only when exactly one account says it is this member,
      // as for UPI IDs: anyone with the link can claim to be anyone.
      const claims = await prisma.userGroup.findMany({
        where: { groupId, participantId: { in: [from, to] } },
        select: {
          participantId: true,
          user: { select: { email: true, upiId: true } },
        },
      })
      const only = (participantId: string) => {
        const matching = claims.filter((c) => c.participantId === participantId)
        return matching.length === 1 ? matching[0].user : undefined
      }
      const debtor = only(from)
      if (debtor) {
        const name = (id: string) =>
          group.participants.find((p) => p.id === id)?.name ?? ''
        const currency = getCurrencyFromGroup(group)
        const link = `${effectiveBaseUrl ?? ''}/groups/${groupId}/balances`
        try {
          await sendReminderEmail({
            to: debtor.email,
            groupName: group.name,
            link,
            message: reminderMessage({
              fromName: name(from),
              toName: name(to),
              amountText: formatCurrency(currency, debt.amount, 'en-US'),
              groupName: group.name,
              url: link,
              upiId: only(to)?.upiId,
            }),
          })
          await prisma.balanceReminder.update({
            where: { id: reminder.id },
            data: { emailed: true },
          })
          reminder.emailed = true
        } catch (error) {
          // The in-app reminder still stands.
          console.error('Sending a reminder email failed', error)
        }
      }

      return { reminder, alreadySent: false }
    }),
})
