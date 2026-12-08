/**
 * The maths behind "Snap and split" (VAS-16): share a bill by its items.
 *
 * All amounts are in minor units (paise, cents), as integers, so that every
 * total adds up to the bill exactly.
 */

export type BillItem = {
  id: string
  name: string
  /** Price in minor units. */
  price: number
  /** Unselected items are not split: they stay with the payer. */
  selected: boolean
  /** Who shared this item, as participant ids. Empty means the payer. */
  sharedBy: string[]
}

export type PersonShare = {
  participantId: string
  /** This person's part of each item they shared, in item order. */
  items: { itemId: string; amount: number }[]
  /** Sum of `items`. */
  subtotal: number
  /** Their part of tax, service and discounts. */
  adjustment: number
  /** subtotal + adjustment. */
  total: number
}

/**
 * Split `amount` into `count` integer parts that add up to it exactly. The
 * leftover goes to the first part, so 100 over 3 is [34, 33, 33].
 */
export function splitEvenly(amount: number, count: number): number[] {
  if (count <= 0) return []
  const base = Math.trunc(amount / count)
  const parts = Array<number>(count).fill(base)
  parts[0] += amount - base * count
  return parts
}

/**
 * Split `amount` in proportion to `weights`, as integers that add up to it
 * exactly. The leftover goes to the first person with a non-zero weight.
 */
export function splitProportionally(
  amount: number,
  weights: number[],
): number[] {
  const totalWeight = weights.reduce((sum, w) => sum + w, 0)
  if (totalWeight <= 0) return splitEvenly(amount, weights.length)
  const parts = weights.map((w) => Math.trunc((amount * w) / totalWeight))
  const leftover = amount - parts.reduce((sum, p) => sum + p, 0)
  const first = weights.findIndex((w) => w > 0)
  parts[first] += leftover
  return parts
}

/**
 * Split the whole bill equally between `people`, ignoring items.
 */
export function splitBillEqually(
  billTotal: number,
  people: string[],
): PersonShare[] {
  return splitEvenly(billTotal, people.length).map((total, i) => ({
    participantId: people[i],
    items: [],
    subtotal: total,
    adjustment: 0,
    total,
  }))
}

/**
 * Split a bill by its items.
 *
 * - Each selected item is shared evenly by the people who had it; leftover
 *   minor units go to the first of them.
 * - Unselected items, and items nobody is marked on, stay with the payer.
 * - Whatever the bill holds beyond the items (tax, service, or a discount when
 *   negative) is shared in proportion to each person's items.
 * - The totals always add up to `billTotal`.
 *
 * `people` sets the order of the result: everyone in it gets a line, even with
 * no items. The payer is added if missing, and anyone marked on an item but
 * not in `people` is ignored (their part goes to the others on that item, or
 * to the payer).
 */
export function splitBillByItems({
  items,
  billTotal,
  payerId,
  people,
}: {
  items: BillItem[]
  billTotal: number
  payerId: string
  people: string[]
}): PersonShare[] {
  const order = people.includes(payerId) ? people : [...people, payerId]
  const shares = new Map<string, PersonShare>(
    order.map((participantId) => [
      participantId,
      { participantId, items: [], subtotal: 0, adjustment: 0, total: 0 },
    ]),
  )

  for (const item of items) {
    const sharers = item.selected
      ? order.filter((id) => item.sharedBy.includes(id))
      : []
    const takers = sharers.length > 0 ? sharers : [payerId]
    splitEvenly(item.price, takers.length).forEach((amount, i) => {
      const share = shares.get(takers[i])!
      share.items.push({ itemId: item.id, amount })
      share.subtotal += amount
    })
  }

  const list = order.map((id) => shares.get(id)!)
  const itemsTotal = list.reduce((sum, s) => sum + s.subtotal, 0)
  const extra = billTotal - itemsTotal

  // Without any items there is nothing to be proportional to: the payer
  // keeps the whole bill.
  const weights =
    itemsTotal !== 0
      ? list.map((s) => s.subtotal)
      : list.map((s) => (s.participantId === payerId ? 1 : 0))
  splitProportionally(extra, weights).forEach((adjustment, i) => {
    list[i].adjustment = adjustment
    list[i].total = list[i].subtotal + adjustment
  })
  return list
}
