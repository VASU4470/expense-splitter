import {
  canRemindAgain,
  latestReminder,
  reminderMessage,
  remindersFor,
} from './reminders'

const day = 24 * 60 * 60 * 1000
const now = new Date('2026-12-10T12:00:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms)

const reminder = (
  id: string,
  from: string,
  to: string,
  createdAt: Date,
  amount = 1000,
) => ({ id, fromParticipantId: from, toParticipantId: to, amount, createdAt })

describe('latestReminder', () => {
  it('picks the newest reminder for the same debt only', () => {
    const reminders = [
      reminder('old', 'ravi', 'asha', ago(3 * day)),
      reminder('new', 'ravi', 'asha', ago(day)),
      reminder('other', 'anu', 'asha', ago(0)),
    ]
    expect(latestReminder(reminders, 'ravi', 'asha')?.id).toBe('new')
    expect(latestReminder(reminders, 'asha', 'ravi')).toBeUndefined()
  })
})

describe('canRemindAgain', () => {
  it('allows one reminder a day per debt', () => {
    expect(canRemindAgain(undefined, now)).toBe(true)
    expect(canRemindAgain(ago(2 * 60 * 60 * 1000), now)).toBe(false)
    expect(canRemindAgain(ago(day), now)).toBe(true)
  })
})

describe('remindersFor', () => {
  const reimbursements = [
    { from: 'ravi', to: 'asha', amount: 120000 },
    { from: 'anu', to: 'asha', amount: 5000 },
  ]

  it('shows the person who owes their latest reminder with what they owe now', () => {
    const shown = remindersFor(
      'ravi',
      [
        reminder('a', 'ravi', 'asha', ago(2 * day), 150000),
        reminder('b', 'ravi', 'asha', ago(day), 150000),
      ],
      reimbursements,
      now,
    )
    expect(shown).toHaveLength(1)
    expect(shown[0].id).toBe('b')
    expect(shown[0].owed).toBe(120000)
  })

  it('drops reminders once the debt is settled or two weeks old', () => {
    expect(
      remindersFor(
        'ravi',
        [reminder('a', 'ravi', 'anu', ago(day))],
        reimbursements,
        now,
      ),
    ).toEqual([])
    expect(
      remindersFor(
        'anu',
        [reminder('a', 'anu', 'asha', ago(15 * day))],
        reimbursements,
        now,
      ),
    ).toEqual([])
  })

  it('does not show reminders meant for someone else', () => {
    expect(
      remindersFor(
        'asha',
        [reminder('a', 'ravi', 'asha', ago(day))],
        reimbursements,
        now,
      ),
    ).toEqual([])
  })
})

describe('reminderMessage', () => {
  it('names the amount, the group, the UPI ID and the link', () => {
    expect(
      reminderMessage({
        fromName: 'Ravi',
        toName: 'Asha',
        amountText: '₹1,200.00',
        groupName: 'Flat 4B',
        url: 'https://example.com/groups/x/balances',
        upiId: 'asha@okhdfc',
      }),
    ).toBe(
      'Hi Ravi, a friendly reminder: you owe Asha ₹1,200.00 in “Flat 4B”.\n' +
        "Asha's UPI ID: asha@okhdfc\n" +
        'See the details and settle up: https://example.com/groups/x/balances',
    )
  })

  it('leaves the UPI line out when there is none', () => {
    expect(
      reminderMessage({
        fromName: 'Ravi',
        toName: 'Asha',
        amountText: '₹10',
        groupName: 'G',
        url: 'u',
      }),
    ).not.toContain('UPI')
  })
})
