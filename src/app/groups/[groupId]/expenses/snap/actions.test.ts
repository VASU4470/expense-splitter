import { readBillInstructions, readBillPhoto } from './actions'

// See the note in src/components/expense-form-actions.test.ts on why this is a
// `var` reached through an arrow.
var mockCreate = jest.fn()
var mockFlags = { enableSnapSplit: true }

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: class {
    beta = {
      messages: { create: (...args: unknown[]) => mockCreate(...args) },
    }
  },
}))
jest.mock('../../../../../lib/env', () => ({
  env: { ANTHROPIC_API_KEY: 'sk-ant-test' },
}))
jest.mock('../../../../../lib/featureFlags', () => ({
  getRuntimeFeatureFlags: async () => mockFlags,
}))
jest.mock('../../../../../lib/api', () => ({
  getGroup: async (groupId: string) =>
    groupId === 'g1'
      ? {
          id: 'g1',
          participants: [
            { id: 'p-me', name: 'Vasanth' },
            { id: 'p-ravi', name: 'Ravi' },
            { id: 'p-anu', name: 'Anu' },
          ],
        }
      : null,
}))

function respondWith(answer: unknown) {
  mockCreate.mockResolvedValue({
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: JSON.stringify(answer) }],
  })
}

const PHOTO = 'data:image/jpeg;base64,/9j/AAAA'

beforeEach(() => {
  mockCreate.mockReset()
  mockFlags.enableSnapSplit = true
})

describe('readBillPhoto', () => {
  it('sends the photo inline and keeps sensible items', async () => {
    respondWith({
      merchant: ' Toit Brewpub ',
      date: '2026-12-08',
      items: [
        { name: 'Margherita pizza', price: 480 },
        { name: 'Pepperoni pizza', price: 560 },
        { name: '', price: 10 },
        { name: 'Free water', price: 0 },
      ],
      total: 2046,
    })
    expect(await readBillPhoto({ photo: PHOTO })).toEqual({
      merchant: 'Toit Brewpub',
      date: '2026-12-08',
      items: [
        { name: 'Margherita pizza', price: 480 },
        { name: 'Pepperoni pizza', price: 560 },
      ],
      total: 2046,
    })
    const [image] = mockCreate.mock.calls[0][0].messages[0].content
    expect(image).toEqual({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: '/9j/AAAA' },
    })
  })

  it('treats a bad date or total as unknown', async () => {
    respondWith({ merchant: '', date: '8 Dec', items: [], total: 0 })
    expect(await readBillPhoto({ photo: PHOTO })).toMatchObject({
      date: null,
      total: null,
    })
  })

  it('rejects anything but an image data URL, without calling Claude', async () => {
    for (const photo of [
      'https://example.com/a.jpg',
      'data:text/html;base64,PGh0bWw+',
      'data:image/jpeg;base64,' + 'A'.repeat(1_600_000),
    ]) {
      await expect(readBillPhoto({ photo })).rejects.toThrow()
    }
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('refuses when the feature is off', async () => {
    mockFlags.enableSnapSplit = false
    await expect(readBillPhoto({ photo: PHOTO })).rejects.toThrow('not enabled')
  })
})

describe('readBillInstructions', () => {
  const items = [
    { name: 'Margherita pizza', price: 480 },
    { name: 'Beer ×2', price: 600 },
    { name: 'Cigarettes', price: 350 },
  ]
  const read = (text: string) =>
    readBillInstructions({
      groupId: 'g1',
      text,
      items,
      merchant: 'Toit',
      activeUserId: 'p-me',
    })

  it('maps names to participants, per item', async () => {
    respondWith({
      title: 'Dinner at Toit',
      payer: 'vasanth',
      people: ['Vasanth', 'Ravi', 'Anu'],
      items: [
        { index: 0, selected: true, sharedBy: ['Vasanth', 'Ravi', 'Anu'] },
        { index: 1, selected: true, sharedBy: ['Ravi', 'Vasanth'] },
        { index: 2, selected: false, sharedBy: [] },
      ],
      unknownNames: [],
    })
    expect(
      await read(
        'I paid. Pizza with Ravi and Anu, beers me and Ravi, leave out the cigarettes',
      ),
    ).toEqual({
      title: 'Dinner at Toit',
      paidBy: 'p-me',
      people: ['p-me', 'p-ravi', 'p-anu'],
      items: [
        { selected: true, sharedBy: ['p-me', 'p-ravi', 'p-anu'] },
        { selected: true, sharedBy: ['p-me', 'p-ravi'] },
        { selected: false, sharedBy: ['p-me', 'p-ravi', 'p-anu'] },
      ],
      unknownNames: [],
      source: 'claude',
    })
    const request = mockCreate.mock.calls[0][0]
    expect(request.system).toContain('0. "Margherita pizza" 480')
    expect(request.system).toContain('The person speaking is "Vasanth"')
    expect(request.messages[0].content).toContain('I paid.')
  })

  it('flags unknown names and gives unmentioned items to everyone in', async () => {
    respondWith({
      title: '',
      payer: 'Meera',
      people: ['Ravi', 'Anu', 'Meera'],
      items: [{ index: 0, selected: true, sharedBy: ['Anu', 'Kiran'] }],
      unknownNames: ['Kiran'],
    })
    const result = await read('Meera paid, pizza for Anu and Kiran')
    expect(result.paidBy).toBeNull()
    expect(result.people).toEqual(['p-ravi', 'p-anu'])
    expect(result.items[0].sharedBy).toEqual(['p-anu'])
    expect(result.items[1]).toEqual({
      selected: true,
      sharedBy: ['p-ravi', 'p-anu'],
    })
    expect(result.unknownNames.sort()).toEqual(['Kiran', 'Meera'])
  })

  it('reads a simple instruction for free, without Claude', async () => {
    const result = await read('I paid, split with Ravi and Anu')
    expect(result).toMatchObject({
      paidBy: 'p-me',
      people: ['p-me', 'p-ravi', 'p-anu'],
      source: 'local',
    })
    expect(result.items).toHaveLength(3)
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('uses the free reading when Claude fails', async () => {
    mockCreate.mockRejectedValue(new Error('credit balance is too low'))
    const result = await read('I paid, beer only for Ravi and me')
    expect(mockCreate).toHaveBeenCalled()
    expect(result).toMatchObject({ paidBy: 'p-me', source: 'local' })
  })

  it('falls back to everyone when Claude refuses', async () => {
    mockCreate.mockResolvedValue({ stop_reason: 'refusal', content: [] })
    const result = await read('whatever')
    expect(result.people).toEqual(['p-me', 'p-ravi', 'p-anu'])
    expect(result.items.every((i) => i.selected)).toBe(true)
  })

  it('refuses an empty instruction or unknown group', async () => {
    await expect(read('  ')).rejects.toThrow()
    await expect(
      readBillInstructions({ groupId: 'nope', text: 'x', items }),
    ).rejects.toThrow('Group not found')
    expect(mockCreate).not.toHaveBeenCalled()
  })
})
