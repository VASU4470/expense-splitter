import type { Reimbursement } from '@/lib/balances'

/** One reminder per debt a day, so nobody gets spammed. */
export const REMINDER_COOLDOWN_MS = 20 * 60 * 60 * 1000

/** How long a reminder keeps showing to the person who owes. */
export const REMINDER_SHOWN_FOR_MS = 14 * 24 * 60 * 60 * 1000

export type ReminderLike = {
  id: string
  fromParticipantId: string
  toParticipantId: string
  amount: number
  createdAt: Date
}

/** The latest reminder for this debt, if any. */
export function latestReminder<T extends ReminderLike>(
  reminders: T[],
  from: string,
  to: string,
): T | undefined {
  let latest: T | undefined
  for (const reminder of reminders) {
    if (
      reminder.fromParticipantId === from &&
      reminder.toParticipantId === to &&
      (!latest || reminder.createdAt > latest.createdAt)
    ) {
      latest = reminder
    }
  }
  return latest
}

/** Whether a new reminder may be sent, given the last one for the same debt. */
export function canRemindAgain(last: Date | undefined, now = new Date()) {
  return !last || now.getTime() - last.getTime() >= REMINDER_COOLDOWN_MS
}

/**
 * The reminders to show the person who owes: the latest one per person they
 * still owe, from the last two weeks. A debt that was settled drops out.
 */
export function remindersFor<T extends ReminderLike>(
  participantId: string,
  reminders: T[],
  reimbursements: Reimbursement[],
  now = new Date(),
): (T & { owed: number })[] {
  return reimbursements.flatMap((reimbursement) => {
    if (reimbursement.from !== participantId) return []
    const latest = latestReminder(
      reminders,
      reimbursement.from,
      reimbursement.to,
    )
    if (
      !latest ||
      now.getTime() - latest.createdAt.getTime() > REMINDER_SHOWN_FOR_MS
    ) {
      return []
    }
    return [{ ...latest, owed: reimbursement.amount }]
  })
}

/** The text sent on WhatsApp, SMS or email. */
export function reminderMessage({
  fromName,
  toName,
  amountText,
  groupName,
  url,
  upiId,
}: {
  /** Who owes. */
  fromName: string
  /** Who is owed. */
  toName: string
  amountText: string
  groupName: string
  url: string
  upiId?: string | null
}) {
  const lines = [
    `Hi ${fromName}, a friendly reminder: you owe ${toName} ${amountText} in “${groupName}”.`,
  ]
  if (upiId) lines.push(`${toName}'s UPI ID: ${upiId}`)
  lines.push(`See the details and settle up: ${url}`)
  return lines.join('\n')
}
