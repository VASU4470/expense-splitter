import type { getGroupExpenses } from '@/lib/api'
import {
  CategorySpending,
  getSpendingByCategory,
  getSpendingByParticipant,
  getTotalGroupSpending,
} from '@/lib/totals'

type Expenses = NonNullable<Awaited<ReturnType<typeof getGroupExpenses>>>

export type MonthSummaryPerson = {
  participantId: string
  name: string
  /** What they paid for the group this month. */
  paid: number
  /** What their part of this month's spending came to. */
  share: number
  /** paid - share: what the month left them owed (+) or owing (-). */
  net: number
}

export type MonthSummary = {
  /** `YYYY-MM`. */
  month: string
  previousMonth: string
  nextMonth: string
  total: number
  previousTotal: number
  expenseCount: number
  /** Money paid back between members this month. */
  settled: number
  /** Spending from repeating expenses, such as rent. */
  repeating: number
  topCategories: CategorySpending[]
  people: MonthSummaryPerson[]
  /** The first month with expenses, so the picker knows where to stop. */
  firstMonth: string | null
}

export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/** `YYYY-MM` of a date-only expense date (stored as UTC midnight). */
export function monthOf(date: Date) {
  return date.toISOString().slice(0, 7)
}

/** `YYYY-MM` shifted by `delta` months. */
export function shiftMonth(month: string, delta: number) {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1))
  return monthOf(date)
}

/** `YYYY-MM` of the user's local today. */
export function currentMonth(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/**
 * A month in a group, at a glance: what was spent, how it compares to the
 * month before, where it went, and each person's part of it.
 */
export function getMonthSummary(
  participants: { id: string; name: string }[],
  expenses: Expenses,
  month: string,
): MonthSummary {
  const previousMonth = shiftMonth(month, -1)
  const inMonth = expenses.filter((e) => monthOf(e.expenseDate) === month)
  const inPrevious = expenses.filter(
    (e) => monthOf(e.expenseDate) === previousMonth,
  )
  const spending = inMonth.filter((e) => !e.isReimbursement)

  let firstMonth: string | null = null
  for (const expense of expenses) {
    const m = monthOf(expense.expenseDate)
    if (!firstMonth || m < firstMonth) firstMonth = m
  }

  return {
    month,
    previousMonth,
    nextMonth: shiftMonth(month, 1),
    total: getTotalGroupSpending(inMonth),
    previousTotal: getTotalGroupSpending(inPrevious),
    expenseCount: spending.length,
    settled: inMonth
      .filter((e) => e.isReimbursement)
      .reduce((sum, e) => sum + Math.abs(e.amount), 0),
    repeating: spending
      .filter((e) => e.recurrenceRule && e.recurrenceRule !== 'NONE')
      .reduce((sum, e) => sum + e.amount, 0),
    topCategories: getSpendingByCategory(inMonth).slice(0, 3),
    people: getSpendingByParticipant(participants, inMonth)
      .filter((p) => p.paid !== 0 || p.share !== 0)
      .map(({ participantId, name, paid, share }) => ({
        participantId,
        name,
        paid,
        share,
        net: paid - share,
      }))
      .sort((a, b) => b.share - a.share),
    firstMonth,
  }
}

/** Percentage change from the previous month, or null when there is none. */
export function changeFromPrevious(summary: {
  total: number
  previousTotal: number
}) {
  if (summary.previousTotal <= 0) return null
  return Math.round(
    ((summary.total - summary.previousTotal) / summary.previousTotal) * 100,
  )
}

/** The summary as text, to share on WhatsApp or copy. */
export function monthSummaryText(
  summary: MonthSummary,
  {
    groupName,
    monthName,
    previousMonthName,
    money,
    categoryName,
  }: {
    groupName: string
    monthName: string
    previousMonthName: string
    money: (amount: number) => string
    categoryName: (category: CategorySpending) => string
  },
) {
  const lines = [`${groupName}, ${monthName}`]
  const change = changeFromPrevious(summary)
  let spent = `Spent ${money(summary.total)} on ${summary.expenseCount} ${
    summary.expenseCount === 1 ? 'expense' : 'expenses'
  }`
  if (change !== null && change !== 0) {
    spent += `, ${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than ${previousMonthName}`
  }
  lines.push(spent)
  if (summary.topCategories.length > 0) {
    lines.push(
      `Most on: ${summary.topCategories
        .map((c) => `${categoryName(c)} ${money(c.total)}`)
        .join(', ')}`,
    )
  }
  if (summary.people.length > 0) lines.push('')
  for (const person of summary.people) {
    lines.push(
      `${person.name}: share ${money(person.share)}, paid ${money(person.paid)}`,
    )
  }
  if (summary.settled > 0) {
    lines.push('', `Settled up: ${money(summary.settled)}`)
  }
  return lines.join('\n')
}
