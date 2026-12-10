import { createHash } from 'crypto'

/**
 * Who may change an expense or a settlement: only the person who added it.
 *
 * Groups are shared by link and most people never sign in, so "the person"
 * is the browser they used, known by a random `device` cookie (set by
 * src/proxy.ts), and, when they were signed in, their account, which follows
 * them to other devices. Only a hash of the cookie is stored.
 */

export { DEVICE_COOKIE } from '@/lib/device-cookie'

export type Viewer = {
  userId: string | null
  /** SHA-256 of the device cookie, or null when the browser has none. */
  device: string | null
}

export type Owned = {
  createdByUserId: string | null
  createdByDevice: string | null
}

export function hashDevice(token: string) {
  return createHash('sha256').update(`device:${token}`).digest('hex')
}

/** The owner columns to store on something the viewer creates. */
export function ownerFields(viewer: Viewer): Owned {
  return { createdByUserId: viewer.userId, createdByDevice: viewer.device }
}

/** Whether the viewer added this record. False for records nobody owns. */
export function isOwner(record: Owned, viewer: Viewer) {
  return (
    (!!record.createdByUserId && record.createdByUserId === viewer.userId) ||
    (!!record.createdByDevice && record.createdByDevice === viewer.device)
  )
}

/**
 * Whether the viewer may edit or delete this record: its owner, or anyone
 * when it predates owners (both columns null), so old groups keep working.
 */
export function canManage(record: Owned, viewer: Viewer) {
  if (!record.createdByUserId && !record.createdByDevice) return true
  return isOwner(record, viewer)
}
