import {
  BillItem,
  splitBillByItems,
  splitBillEqually,
  splitEvenly,
  splitProportionally,
} from './item-split'

const item = (
  id: string,
  price: number,
  sharedBy: string[],
  selected = true,
): BillItem => ({ id, name: id, price, selected, sharedBy })

const totals = (shares: { participantId: string; total: number }[]) =>
  Object.fromEntries(shares.map((s) => [s.participantId, s.total]))
const sum = (shares: { total: number }[]) =>
  shares.reduce((a, s) => a + s.total, 0)

describe('splitEvenly', () => {
  it('puts the leftover on the first part', () => {
    expect(splitEvenly(100, 3)).toEqual([34, 33, 33])
    expect(splitEvenly(101, 3)).toEqual([35, 33, 33])
    expect(splitEvenly(99, 3)).toEqual([33, 33, 33])
  })
  it('handles negative amounts (discounts)', () => {
    expect(splitEvenly(-100, 3)).toEqual([-34, -33, -33])
  })
  it('returns nothing for nobody', () => {
    expect(splitEvenly(100, 0)).toEqual([])
  })
})

describe('splitProportionally', () => {
  it('adds up exactly, leftover on the first weighted person', () => {
    const parts = splitProportionally(100, [1, 1, 1])
    expect(parts).toEqual([34, 33, 33])
    expect(splitProportionally(100, [0, 1, 1])).toEqual([0, 50, 50])
    expect(splitProportionally(101, [0, 1, 1])).toEqual([0, 51, 50])
  })
  it('falls back to even with no weights', () => {
    expect(splitProportionally(10, [0, 0])).toEqual([5, 5])
  })
})

describe('splitBillByItems', () => {
  // The prototype's bill: ₹1,860 of items plus ₹186 tax and service.
  const people = ['me', 'ravi', 'anu']
  const bill = [
    item('margherita', 48000, ['me', 'ravi', 'anu']),
    item('pepperoni', 56000, ['me', 'ravi', 'anu']),
    item('beer', 60000, ['me', 'ravi']),
    item('garlic bread', 22000, ['me', 'ravi', 'anu']),
  ]

  it('shares tax in proportion to items and adds up to the bill', () => {
    const shares = splitBillByItems({
      items: bill,
      billTotal: 204600,
      payerId: 'me',
      people,
    })
    expect(sum(shares)).toBe(204600)
    // Pizzas and bread split three ways leave a paisa over, which goes to
    // the first person (me): 16000 + 18668 + 30000 + 7334 = 72002.
    expect(shares.map((s) => s.subtotal)).toEqual([72002, 71999, 41999])
    // Tax 18600 in proportion to those, leftover again on me.
    expect(shares.map((s) => s.adjustment)).toEqual([7202, 7199, 4199])
    expect(totals(shares)).toEqual({ me: 79204, ravi: 79198, anu: 46198 })
  })

  it('keeps unselected items with the payer', () => {
    const items = bill.map((i) =>
      i.id === 'beer' ? { ...i, selected: false } : i,
    )
    const shares = splitBillByItems({
      items,
      billTotal: 186000,
      payerId: 'ravi',
      people,
    })
    expect(sum(shares)).toBe(186000)
    expect(shares[1].items).toContainEqual({ itemId: 'beer', amount: 60000 })
    expect(shares[0].items.map((i) => i.itemId)).not.toContain('beer')
  })

  it('puts the leftover paisa of an uneven item on the first person', () => {
    const shares = splitBillByItems({
      items: [item('chai', 100, ['me', 'ravi', 'anu'])],
      billTotal: 100,
      payerId: 'anu',
      people,
    })
    expect(shares.map((s) => s.total)).toEqual([34, 33, 33])
  })

  it('first person means first in group order, not in the item list', () => {
    const shares = splitBillByItems({
      items: [item('chai', 100, ['anu', 'ravi', 'me'])],
      billTotal: 100,
      payerId: 'anu',
      people,
    })
    expect(totals(shares)).toEqual({ me: 34, ravi: 33, anu: 33 })
  })

  it('gives a person in no items nothing, tax included', () => {
    const shares = splitBillByItems({
      items: [item('beer', 60000, ['me', 'ravi'])],
      billTotal: 66000,
      payerId: 'me',
      people,
    })
    expect(totals(shares)).toEqual({ me: 33000, ravi: 33000, anu: 0 })
    expect(shares[2].items).toEqual([])
  })

  it('shares a discount in proportion too', () => {
    const shares = splitBillByItems({
      items: [item('a', 30000, ['me']), item('b', 10000, ['ravi'])],
      billTotal: 36000, // 10% off
      payerId: 'me',
      people,
    })
    expect(totals(shares)).toEqual({ me: 27000, ravi: 9000, anu: 0 })
  })

  it('rounds proportional tax so the total is exact', () => {
    const shares = splitBillByItems({
      items: [
        item('a', 333, ['me']),
        item('b', 333, ['ravi']),
        item('c', 334, ['anu']),
      ],
      billTotal: 1101,
      payerId: 'me',
      people,
    })
    expect(sum(shares)).toBe(1101)
    for (const s of shares) expect(Number.isInteger(s.total)).toBe(true)
  })

  it('gives an item nobody is marked on to the payer', () => {
    const shares = splitBillByItems({
      items: [item('mystery', 500, [])],
      billTotal: 500,
      payerId: 'ravi',
      people,
    })
    expect(totals(shares)).toEqual({ me: 0, ravi: 500, anu: 0 })
  })

  it('ignores sharers who are not in, and adds a payer who is not', () => {
    const shares = splitBillByItems({
      items: [item('x', 100, ['me', 'stranger'])],
      billTotal: 100,
      payerId: 'kiran',
      people,
    })
    expect(totals(shares)).toEqual({ me: 100, ravi: 0, anu: 0, kiran: 0 })
  })

  it('with no items, the payer keeps the bill', () => {
    const shares = splitBillByItems({
      items: [],
      billTotal: 999,
      payerId: 'ravi',
      people,
    })
    expect(totals(shares)).toEqual({ me: 0, ravi: 999, anu: 0 })
  })
})

describe('splitBillEqually', () => {
  it('splits the whole bill, leftover on the first person', () => {
    expect(
      splitBillEqually(204600, ['me', 'ravi', 'anu']).map((s) => s.total),
    ).toEqual([68200, 68200, 68200])
    expect(
      splitBillEqually(100, ['me', 'ravi', 'anu']).map((s) => s.total),
    ).toEqual([34, 33, 33])
  })
})
