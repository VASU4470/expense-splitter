import { Browser, Page } from '@playwright/test'
import { addExpense, createGroup, openExpense, uniqueSuffix } from './app'
import { expect, test } from './fixtures'

/** A second person: their own browser, so their own `device` cookie. */
async function otherPerson(browser: Browser, baseURL: string) {
  const context = await browser.newContext({
    locale: 'en-US',
    timezoneId: 'UTC',
  })
  await context.addCookies([
    { name: 'NEXT_LOCALE', value: 'en-US', url: baseURL },
  ])
  await context.route('https://flagcdn.com/**', (route) => route.abort())
  return context.newPage()
}

async function openGroupAs(page: Page, groupId: string, name: string) {
  await page.addInitScript(
    ([id, who]) => {
      // Pick "who are you" up front, without the dialog.
      window.localStorage.setItem(`${id}-activeUser`, who)
    },
    [groupId, name],
  )
}

test('only the person who added an expense can change it; others comment', async ({
  page,
  browser,
  baseURL,
}) => {
  const groupId = await createGroup(page, {
    name: `E2E Owner ${uniqueSuffix()}`,
    participants: ['Alice', 'Bob'],
  })
  await addExpense(page, groupId, {
    title: 'Dinner',
    amount: '100',
    paidBy: 'Alice',
  })

  // Alice added it: she sees the form, with Save and Delete.
  await openExpense(page, 'Dinner')
  await expect(page.getByTestId('expense-owner-note')).toContainText(
    'You added this',
  )
  await expect(
    page.getByRole('button', { name: 'Save', exact: true }),
  ).toBeVisible()

  // Bob, in his own browser, sees it read-only and can only comment.
  const bob = await otherPerson(browser, baseURL!)
  const group = await page.request.get(
    `/api/trpc/groups.get?input=${encodeURIComponent(JSON.stringify({ json: { groupId } }))}`,
  )
  const bobId = (await group.json()).result.data.json.group.participants.find(
    (p: { name: string }) => p.name === 'Bob',
  ).id
  await openGroupAs(bob, groupId, bobId)
  await bob.goto(`/groups/${groupId}/expenses`)
  await openExpense(bob, 'Dinner')
  await expect(bob.getByTestId('expense-owner-note')).toContainText(
    'Only they can edit',
  )
  await expect(bob.locator('input[name="title"]')).toBeDisabled()
  await expect(
    bob.getByRole('button', { name: 'Save', exact: true }),
  ).toHaveCount(0)
  await expect(bob.getByRole('button', { name: 'Delete' })).toHaveCount(0)

  // The server refuses too, whatever the page shows.
  const expenseId = bob.url().split('/expenses/')[1].split('/')[0]
  const forbidden = await bob.request.post('/api/trpc/groups.expenses.delete', {
    data: { json: { groupId, expenseId } },
  })
  expect(forbidden.status()).toBe(403)

  await bob.getByRole('button', { name: 'Duplicate entry' }).click()
  await bob
    .getByPlaceholder('Write a comment')
    .fill('Ravi already added this one')
  await bob.getByRole('button', { name: 'Post comment' }).click()
  const bobComment = bob.getByTestId('expense-comment')
  await expect(bobComment).toContainText('Bob')
  await expect(bobComment).toContainText('Duplicate entry')
  await expect(bobComment.getByRole('button', { name: 'Delete' })).toBeVisible()
  await expect(
    bobComment.getByRole('button', { name: 'Mark done' }),
  ).toHaveCount(0)

  // Alice sees the open comment on the list, and marks it done.
  await page.goto(`/groups/${groupId}/expenses`)
  await expect(
    page
      .getByTestId('expense-card')
      .filter({ hasText: 'Dinner' })
      .getByTestId('expense-open-comments'),
  ).toContainText('1')
  await openExpense(page, 'Dinner')
  const aliceView = page.getByTestId('expense-comment')
  await expect(aliceView).toContainText('Ravi already added this one')
  await expect(aliceView.getByRole('button', { name: 'Delete' })).toHaveCount(0)
  await aliceView.getByRole('button', { name: 'Mark done' }).click()
  await expect(aliceView).toContainText('Done')

  await bob.context().close()
})
