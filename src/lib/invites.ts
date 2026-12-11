import { APP_NAME } from '@/lib/brand'

/**
 * The link to a group, for inviting people. With `participantId`, it is a
 * personal invite: the group opens with "Hi Priya, is this you?" instead of
 * asking the newcomer to find themselves in a list.
 */
export function inviteUrl(
  baseUrl: string,
  groupId: string,
  participantId?: string,
) {
  const url = new URL(`/groups/${groupId}/expenses`, baseUrl)
  url.searchParams.set('ref', participantId ? 'invite' : 'share')
  if (participantId) url.searchParams.set('as', participantId)
  return url.toString()
}

/**
 * The message sent with an invite, on WhatsApp or anywhere else. The link is
 * on its own last line, so chat apps show their preview card under it.
 */
export function inviteMessage({
  groupName,
  url,
  toName,
  fromName,
}: {
  groupName: string
  url: string
  toName?: string
  fromName?: string
}) {
  const hello = toName ? `Hi ${toName}! ` : ''
  const who = fromName ? `${fromName} added you` : "You've been added"
  return (
    `${hello}${who} to "${groupName}" on ${APP_NAME}, to split our costs. ` +
    `Open this to see the expenses and what you owe. No sign-up needed:\n${url}`
  )
}

/** The member a personal invite is for, if the link has one for this group. */
export function invitedParticipant<P extends { id: string }>(
  participants: P[],
  as: string | null | undefined,
) {
  if (!as) return undefined
  return participants.find((p) => p.id === as)
}

/** "Asha, Ravi and 3 others", for the link preview. */
export function memberSummary(names: string[], max = 3) {
  const shown = names.slice(0, max)
  const rest = names.length - shown.length
  if (rest > 0) return `${shown.join(', ')} and ${rest} more`
  if (shown.length <= 1) return shown.join('')
  return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`
}
