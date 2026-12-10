'use client'

import { linkGroupParticipant } from '@/app/account-actions'
import { useActiveUser } from '@/lib/hooks'
import { useEffect } from 'react'

/**
 * When signed in, tell the server which member of this group you are (the
 * one picked in "Who are you?"), so the group sees your profile.
 */
export function LinkMeToGroup({ groupId }: { groupId: string }) {
  const activeUser = useActiveUser(groupId)
  useEffect(() => {
    if (!activeUser || activeUser === 'None') return
    linkGroupParticipant(groupId, activeUser).catch(() => {})
  }, [groupId, activeUser])
  return null
}
