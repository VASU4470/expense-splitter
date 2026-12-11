import { addExpense, createGroup, uniqueSuffix } from './app'
import { expect, test } from './fixtures'
import { money } from './ui'

// The welcome is the "Who are you?" dialog, so the seeding is switched off.
test.use({ seedActiveUser: false })

test('a personal invite opens with "Hi <name>" and their balance', async ({
  page,
  browser,
}) => {
  const groupId = await createGroup(page, {
    name: `E2E Invite ${uniqueSuffix()}`,
    participants: ['Alice', 'Bob', 'Carol'],
  })
  await addExpense(page, groupId, {
    title: 'Dinner',
    amount: '90',
    paidBy: 'Alice',
  })

  // Each member has their own invite in the share menu.
  await page.goto(`/groups/${groupId}/expenses`)
  await page.getByTestId('share-button').click()
  await expect(page.getByTestId('invite-group-whatsapp')).toBeVisible()
  const bobRow = page.getByTestId('invite-person').filter({ hasText: 'Bob' })
  const bobUrl = await bobRow.getAttribute('data-url')
  expect(bobUrl).toMatch(/ref=invite&as=/)
  const whatsapp = await bobRow.getByRole('link').getAttribute('href')
  expect(decodeURIComponent(whatsapp!)).toContain('Hi Bob!')

  // Bob opens it on his own phone: nothing stored there yet.
  const bobContext = await browser.newContext({ locale: 'en-US' })
  const bob = await bobContext.newPage()
  await bob.goto(new URL(bobUrl!).pathname + new URL(bobUrl!).search)

  const dialog = bob.getByRole('dialog')
  await expect(dialog).toContainText('Hi Bob!')
  await expect(dialog.getByTestId('invite-welcome')).toContainText(
    `You owe ${money(30)}`,
  )
  await dialog.getByRole('button', { name: "Yes, I'm Bob" }).click()
  await expect(dialog).toBeHidden()

  const stored = await bob.evaluate(
    (id) => localStorage.getItem(`${id}-activeUser`),
    groupId,
  )
  expect(stored).toBeTruthy()
  expect(stored).not.toBe('None')

  // The share menu now invites the others in Bob's name.
  await bob.reload()
  await bob.getByTestId('share-button').click()
  await expect(bob.getByTestId('invite-person')).toHaveCount(2)
  const aliceInvite = await bob
    .getByTestId('invite-person')
    .filter({ hasText: 'Alice' })
    .getByRole('link')
    .getAttribute('href')
  expect(decodeURIComponent(aliceInvite!)).toContain('Hi Alice! Bob added you')

  await bobContext.close()
})

test('"I\'m someone else" falls back to the list', async ({
  page,
  browser,
}) => {
  const groupId = await createGroup(page, {
    name: `E2E Invite other ${uniqueSuffix()}`,
    participants: ['Alice', 'Bob'],
  })
  await page.goto(`/groups/${groupId}/expenses`)
  await page.getByTestId('share-button').click()
  const url = await page
    .getByTestId('invite-person')
    .filter({ hasText: 'Bob' })
    .getAttribute('data-url')

  const context = await browser.newContext({ locale: 'en-US' })
  const other = await context.newPage()
  await other.goto(new URL(url!).pathname + new URL(url!).search)
  const dialog = other.getByRole('dialog')
  await expect(dialog).toContainText('Hi Bob!')
  await expect(dialog).toContainText("You're all settled up here.")
  await dialog.getByRole('button', { name: "I'm someone else" }).click()
  await expect(dialog).toContainText('Who are you?')
  await expect(dialog.getByLabel('Alice', { exact: true })).toBeVisible()
  await context.close()
})

test('a group link has its own preview card', async ({ page, request }) => {
  const name = `E2E Preview ${uniqueSuffix()}`
  const groupId = await createGroup(page, {
    name,
    participants: ['Alice', 'Bob'],
  })
  const html = await (
    await request.get(`/groups/${groupId}/expenses?ref=share`)
  ).text()
  expect(html).toContain(`Join &quot;${name}&quot;`)
  const image = /<meta property="og:image" content="([^"]+)"/.exec(html)
  expect(image?.[1]).toContain(`/groups/${groupId}/opengraph-image`)

  const png = await request.get(new URL(image![1]).pathname)
  expect(png.status()).toBe(200)
  expect(png.headers()['content-type']).toBe('image/png')
})
