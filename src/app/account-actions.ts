'use server'

import {
  createLoginToken,
  endSession,
  getCurrentUser,
  normaliseEmail,
  redeemLoginToken,
  setSessionCookie,
} from '@/lib/auth'
import { sendSignInEmail } from '@/lib/email'
import { effectiveBaseUrl } from '@/lib/env'
import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import { prisma } from '@/lib/prisma'
import { profileSchema, type ProfileValues } from '@/lib/profile'

async function isEnabled() {
  return (await getRuntimeFeatureFlags()).enableEmailSignIn
}

/** Whether sign-in is on, and who is signed in. */
export async function getAccount() {
  if (!(await isEnabled())) return { enabled: false, email: null }
  const user = await getCurrentUser()
  return { enabled: true, email: user?.email ?? null }
}

export async function requestSignInLink(
  email: string,
): Promise<'sent' | 'invalid' | 'tooMany' | 'failed'> {
  if (!(await isEnabled())) return 'failed'
  const address = normaliseEmail(email)
  if (!address) return 'invalid'
  const token = await createLoginToken(address)
  if (!token) return 'tooMany'
  // The link is built from the configured base URL, never from the request's
  // Host header: a forged header would otherwise send someone a link, with a
  // live token in it, to a site of the forger's choosing.
  const link = `${effectiveBaseUrl}/sign-in/verify?token=${encodeURIComponent(token)}`
  try {
    await sendSignInEmail(address, link)
    return 'sent'
  } catch (error) {
    console.error(error)
    return 'failed'
  }
}

/**
 * Finish signing in from the emailed link. A button press calls this, not
 * opening the link, so that mail scanners that open links can't use it up.
 */
export async function completeSignIn(token: string) {
  if (!(await isEnabled()) || typeof token !== 'string' || !token) return false
  const result = await redeemLoginToken(token)
  if (!result) return false
  await setSessionCookie(result.sessionToken)
  return true
}

export async function signOut() {
  await endSession()
}

/**
 * Join this device's groups to the account, and return all the account's
 * groups, newest first. Returns null when nobody is signed in.
 */
export async function syncAccountGroups(localGroupIds: string[]) {
  if (!(await isEnabled())) return null
  const user = await getCurrentUser()
  if (!user) return null

  const ids = Array.from(new Set(localGroupIds.map(String))).slice(0, 500)
  if (ids.length) {
    const existing = await prisma.group.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    })
    await prisma.userGroup.createMany({
      data: existing.map(({ id }) => ({ userId: user.id, groupId: id })),
      skipDuplicates: true,
    })
  }

  const memberships = await prisma.userGroup.findMany({
    where: { userId: user.id },
    include: { group: { select: { id: true, name: true } } },
    orderBy: { joinedAt: 'desc' },
  })
  return memberships.map(({ group }) => group)
}

/** Remove a group from the account, as removing it from the list does. */
export async function forgetAccountGroup(groupId: string) {
  if (!(await isEnabled())) return
  const user = await getCurrentUser()
  if (!user) return
  await prisma.userGroup.deleteMany({
    where: { userId: user.id, groupId: String(groupId) },
  })
}

/** The signed-in person's profile, or null. */
export async function getProfile() {
  if (!(await isEnabled())) return null
  const user = await getCurrentUser()
  if (!user) return null
  return {
    email: user.email,
    name: user.name ?? '',
    upiId: user.upiId ?? '',
    photo: user.photo ?? null,
  }
}

export async function saveProfile(values: ProfileValues) {
  if (!(await isEnabled())) return false
  const user = await getCurrentUser()
  if (!user) return false
  const parsed = profileSchema.safeParse(values)
  if (!parsed.success) return false
  await prisma.user.update({
    where: { id: user.id },
    data: {
      name: parsed.data.name || null,
      upiId: parsed.data.upiId || null,
      photo: parsed.data.photo,
    },
  })
  return true
}

/**
 * Remember which member of a group the signed-in person is (the one they
 * picked in "Who are you?"), so the group sees their profile and UPI ID.
 */
export async function linkGroupParticipant(
  groupId: string,
  participantId: string | null,
) {
  if (!(await isEnabled())) return
  const user = await getCurrentUser()
  if (!user) return
  const participant = participantId
    ? await prisma.participant.findFirst({
        where: { id: String(participantId), groupId: String(groupId) },
        select: { id: true },
      })
    : null
  if (participantId && !participant) return
  await prisma.userGroup.upsert({
    where: { userId_groupId: { userId: user.id, groupId: String(groupId) } },
    create: {
      userId: user.id,
      groupId: String(groupId),
      participantId: participant?.id ?? null,
    },
    update: { participantId: participant?.id ?? null },
  })
}
