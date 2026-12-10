import { prisma } from '@/lib/prisma'
import { baseProcedure } from '@/trpc/init'
import { z } from 'zod'

/**
 * Profiles of the group's members who signed in and said which member they
 * are: name, photo and UPI ID, so others can pay them in one tap.
 */
export const listGroupProfilesProcedure = baseProcedure
  .input(z.object({ groupId: z.string().min(1).max(64) }))
  .query(async ({ input: { groupId } }) => {
    const links = await prisma.userGroup.findMany({
      where: { groupId, participantId: { not: null } },
      select: {
        participantId: true,
        user: { select: { name: true, upiId: true, photo: true } },
      },
    })
    // Anyone with the link can say they are anyone. When two accounts claim
    // the same member, show neither's UPI ID: money must not go to the
    // wrong person.
    const claims = new Map<string, number>()
    for (const { participantId } of links) {
      claims.set(participantId!, (claims.get(participantId!) ?? 0) + 1)
    }
    const seen = new Set<string>()
    return {
      profiles: links.flatMap(({ participantId, user }) => {
        if (seen.has(participantId!)) return []
        seen.add(participantId!)
        const disputed = claims.get(participantId!)! > 1
        return [
          {
            participantId: participantId!,
            name: user.name,
            upiId: disputed ? null : user.upiId,
            photo: disputed ? null : user.photo,
            disputed,
          },
        ]
      }),
    }
  })
