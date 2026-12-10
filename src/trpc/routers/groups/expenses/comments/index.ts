import { ExpenseCommentKind } from '@/generated/prisma/client'
import { isOwner, ownerFields } from '@/lib/ownership'
import { prisma } from '@/lib/prisma'
import { randomId } from '@/lib/random'
import { getViewer } from '@/lib/viewer'
import { baseProcedure, createTRPCRouter } from '@/trpc/init'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

const expenseRef = z.object({
  groupId: z.string().min(1).max(64),
  expenseId: z.string().min(1).max(64),
})

async function findExpense(groupId: string, expenseId: string) {
  const expense = await prisma.expense.findFirst({
    where: { id: expenseId, groupId },
    select: { id: true, createdByUserId: true, createdByDevice: true },
  })
  if (!expense) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Expense not found' })
  }
  return expense
}

/**
 * Comments on an expense or a settlement: how members who did not add it
 * ask for a correction, flag a duplicate or ask for it to be removed. The
 * person who added it marks them done; each author can delete their own.
 */
export const expenseCommentsRouter = createTRPCRouter({
  list: baseProcedure.input(expenseRef).query(async ({ input }) => {
    const [expense, viewer] = await Promise.all([
      findExpense(input.groupId, input.expenseId),
      getViewer(),
    ])
    const comments = await prisma.expenseComment.findMany({
      where: { expenseId: expense.id },
      orderBy: { createdAt: 'asc' },
    })
    const viewerOwnsExpense = isOwner(expense, viewer)
    return {
      comments: comments.map(
        ({ createdByUserId, createdByDevice, ...comment }) => ({
          ...comment,
          isMine: isOwner({ createdByUserId, createdByDevice }, viewer),
        }),
      ),
      /** Whether this viewer added the expense, so may mark comments done. */
      canResolve: viewerOwnsExpense,
    }
  }),

  create: baseProcedure
    .input(
      expenseRef.extend({
        kind: z.enum(ExpenseCommentKind),
        text: z.string().trim().max(1000),
        participantId: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const expense = await findExpense(input.groupId, input.expenseId)
      if (input.kind === 'NOTE' && !input.text) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Say something' })
      }
      const viewer = await getViewer()
      if (!viewer.device && !viewer.userId) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: 'Reload the page and try again.',
        })
      }
      // Only a member of this group can be named as the author.
      const participantId = input.participantId
        ? ((
            await prisma.participant.findFirst({
              where: { id: input.participantId, groupId: input.groupId },
              select: { id: true },
            })
          )?.id ?? null)
        : null
      const comment = await prisma.expenseComment.create({
        data: {
          id: randomId(),
          expenseId: expense.id,
          groupId: input.groupId,
          kind: input.kind,
          text: input.text,
          participantId,
          ...ownerFields(viewer),
        },
      })
      return { commentId: comment.id }
    }),

  resolve: baseProcedure
    .input(
      expenseRef.extend({
        commentId: z.string().min(1).max(64),
        resolved: z.boolean(),
      }),
    )
    .mutation(async ({ input }) => {
      const expense = await findExpense(input.groupId, input.expenseId)
      if (!isOwner(expense, await getViewer())) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the person who added this can mark comments done.',
        })
      }
      await prisma.expenseComment.updateMany({
        where: { id: input.commentId, expenseId: expense.id },
        data: { resolvedAt: input.resolved ? new Date() : null },
      })
      return {}
    }),

  delete: baseProcedure
    .input(expenseRef.extend({ commentId: z.string().min(1).max(64) }))
    .mutation(async ({ input }) => {
      const comment = await prisma.expenseComment.findFirst({
        where: {
          id: input.commentId,
          expenseId: input.expenseId,
          groupId: input.groupId,
        },
      })
      if (!comment) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' })
      }
      if (!isOwner(comment, await getViewer())) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the person who wrote a comment can delete it.',
        })
      }
      await prisma.expenseComment.delete({ where: { id: comment.id } })
      return {}
    }),
})
