import {
  changeFromPrevious,
  currentMonth,
  getMonthSummary,
  monthSummaryText,
  shiftMonth,
} from './month-summary'

type Expenses = Parameters<typeof getMonthSummary>[1]

const people = [
  { id: 'asha', name: 'Asha' },
  { id: 'ravi', name: 'Ravi' },
  { id: 'anu', name: 'Anu' },
]

let nextId = 0
function expense({
  date,
  amount,
  paidBy,
  paidFor,
  isReimbursement = false,
  recurrenceRule = 'NONE',
  category = { id: 1, grouping: 'Food and Drink', name: 'Groceries' },
}: {
  date: string
  amount: number
  paidBy: string
  paidFor: string[]
  isReimbursement?: boolean
  recurrenceRule?: string
  category?: { id: number; grouping: string; name: string }
}) {
  return {
    id: `e${nextId++}`,
    title: 'Expense',
    amount,
    category,
    isReimbursement,
    recurrenceRule,
    splitMode: 'EVENLY',
    expenseDate: new Date(`${date}T00:00:00Z`),
    paidBy: { id: paidBy, name: paidBy },
    paidFor: paidFor.map((id) => ({
      participant: { id, name: id },
      shares: 100,
    })),
  }
}

const rent = { id: 2, grouping: 'Home', name: 'Rent' }
const expenses = [
  expense({
    date: '2026-10-05',
    amount: 60000,
    paidBy: 'asha',
    paidFor: ['asha', 'ravi', 'anu'],
  }),
  expense({
    date: '2026-11-01',
    amount: 3000000,
    paidBy: 'asha',
    paidFor: ['asha', 'ravi', 'anu'],
    recurrenceRule: 'MONTHLY',
    category: rent,
  }),
  expense({
    date: '2026-11-12',
    amount: 90000,
    paidBy: 'ravi',
    paidFor: ['asha', 'ravi'],
  }),
  expense({
    date: '2026-11-20',
    amount: -500000,
    paidBy: 'ravi',
    paidFor: ['asha'],
    isReimbursement: true,
  }),
  expense({
    date: '2026-12-01',
    amount: 3000000,
    paidBy: 'asha',
    paidFor: ['asha', 'ravi', 'anu'],
    recurrenceRule: 'MONTHLY',
    category: rent,
  }),
] as unknown as Expenses

describe('months', () => {
  it('shifts across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })
  it('reads the local month', () => {
    expect(currentMonth(new Date(2026, 11, 31, 23, 0))).toBe('2026-12')
  })
})

describe('getMonthSummary', () => {
  const summary = getMonthSummary(people, expenses, '2026-11')

  it('totals the month, leaving settlements out of spending', () => {
    expect(summary.total).toBe(3090000)
    expect(summary.expenseCount).toBe(2)
    expect(summary.settled).toBe(500000)
    expect(summary.repeating).toBe(3000000)
    expect(summary.previousTotal).toBe(60000)
    expect(summary.firstMonth).toBe('2026-10')
    expect(summary.previousMonth).toBe('2026-10')
    expect(summary.nextMonth).toBe('2026-12')
  })

  it('gives each person their share and what they paid', () => {
    const byId = Object.fromEntries(
      summary.people.map((p) => [p.participantId, p]),
    )
    expect(byId.asha).toMatchObject({ paid: 3000000, share: 1000000 + 45000 })
    expect(byId.ravi).toMatchObject({ paid: 90000, share: 1000000 + 45000 })
    expect(byId.anu).toMatchObject({ paid: 0, share: 1000000 })
    expect(byId.asha.net).toBe(3000000 - 1045000)
    const shares = summary.people.reduce((sum, p) => sum + p.share, 0)
    expect(shares).toBe(summary.total)
  })

  it('lists the top categories, biggest first', () => {
    expect(summary.topCategories.map((c) => c.name)).toEqual([
      'Rent',
      'Groceries',
    ])
  })

  it('is empty for a month with nothing in it', () => {
    const empty = getMonthSummary(people, expenses, '2026-09')
    expect(empty.total).toBe(0)
    expect(empty.people).toEqual([])
  })
})

describe('changeFromPrevious', () => {
  it('is a whole percentage, or null without a previous month', () => {
    expect(changeFromPrevious({ total: 110, previousTotal: 100 })).toBe(10)
    expect(changeFromPrevious({ total: 50, previousTotal: 100 })).toBe(-50)
    expect(changeFromPrevious({ total: 50, previousTotal: 0 })).toBeNull()
  })
})

describe('monthSummaryText', () => {
  it('reads as a short message to share', () => {
    const text = monthSummaryText(
      getMonthSummary(people, expenses, '2026-12'),
      {
        groupName: 'Flat 4B',
        monthName: 'December 2026',
        previousMonthName: 'November 2026',
        money: (amount) => `₹${amount / 100}`,
        categoryName: (c) => c.name,
      },
    )
    expect(text).toBe(
      [
        'Flat 4B, December 2026',
        'Spent ₹30000 on 1 expense, 3% less than November 2026',
        'Most on: Rent ₹30000',
        '',
        'Asha: share ₹10000, paid ₹30000',
        'Ravi: share ₹10000, paid ₹0',
        'Anu: share ₹10000, paid ₹0',
      ].join('\n'),
    )
  })
})
