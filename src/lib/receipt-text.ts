/**
 * Read a bill from the plain text an on-device OCR produced. Free and
 * private, but OCR text is noisy, so the result says whether it adds up:
 * when `confident` is false, the caller asks Claude instead (or lets the user
 * fix the items).
 */
export type LocalReceipt = {
  merchant: string
  /** yyyy-mm-dd, or null. */
  date: string | null
  items: { name: string; price: number }[]
  /** Tax, service and similar lines, which are not items. */
  extras: { name: string; price: number }[]
  total: number | null
  confident: boolean
}

// A line ending in a price: "Margherita pizza 480.00", "Beer x2 ₹600".
// A stray third decimal ("600.660") is OCR noise and is dropped.
const PRICE_AT_END =
  /^(.*?)[\s:.\-–]*(?:₹|rs\.?|inr|\$|€|£)?\s*(\d{1,3}(?:[,]\d{2,3})+|\d+)(?:[.,](\d{2})\d?)?\s*(?:cr|dr)?$/i
// "Masala Dosa  2  120.00  240.00": quantity, rate, amount.
const QTY_RATE = /\s(\d{1,2})\s+(\d{1,6}(?:[.,]\d{1,2})?)\s*$/
const TOTAL_WORDS =
  /\b(grand\s*total|net\s*total|total\s*amount|amount\s*due|amount\s*payable|bill\s*amount|net\s*amount|total|balance\s*due|to\s*pay)\b/i
const SUBTOTAL_WORDS = /\b(sub\s*-?\s*total|subtotal|item\s*total|gross)\b/i
const EXTRA_WORDS =
  /\b(c?gst|s?gst|igst|[cs][o0c][s5]t(?=\s*[@\d])|vat|tax|cess|service\s*charge|service|svc|tip|delivery|packing|packaging|round\s*off|rounding|discount|offer|coupon|savings?)\b/i
const DISCOUNT_WORDS = /\b(discount|offer|coupon|savings?|less)\b/i
const SKIP_WORDS =
  /\b(cash|card|upi|change|tendered|paid|visa|mastercard|gstin|fssai|invoice|bill\s*no|table|covers?|pax|phone|tel|mob|order\s*no|token|thank|qty|rate|amount$|cashier|server|steward|date|time)\b/i
const DATE =
  /\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b|\b(\d{4})-(\d{2})-(\d{2})\b/

function toNumber(whole: string, fraction?: string) {
  return (
    Number(whole.replace(/,/g, '')) + (fraction ? Number(`0.${fraction}`) : 0)
  )
}

function cleanName(name: string) {
  return name
    .replace(/[|_*~=]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–.:,]+|[\s\-–.:,]+$/g, '')
    .trim()
}

function readDate(text: string): string | null {
  const m = DATE.exec(text)
  if (!m) return null
  let year: number, month: number, day: number
  if (m[4]) {
    year = Number(m[4])
    month = Number(m[5])
    day = Number(m[6])
  } else {
    day = Number(m[1])
    month = Number(m[2])
    year = Number(m[3])
    if (year < 100) year += 2000
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(day)}`
}

export function parseReceiptText(text: string): LocalReceipt {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  const items: LocalReceipt['items'] = []
  // Other plausible readings of each item's price, for when they don't add up.
  const alternatives: number[][] = []
  const extras: LocalReceipt['extras'] = []
  const totals: number[] = []
  let subtotal: number | null = null
  let merchant = ''

  for (const line of lines) {
    const match = PRICE_AT_END.exec(line)
    const name = match ? cleanName(match[1]) : ''
    const price = match ? toNumber(match[2], match[3]) : null

    if (!merchant && !match && /\p{L}{3,}/u.test(line) && line.length <= 40) {
      merchant = cleanName(line)
      continue
    }
    if (price === null || !/\p{L}/u.test(name)) continue

    if (SUBTOTAL_WORDS.test(name)) {
      subtotal = price
    } else if (TOTAL_WORDS.test(name)) {
      totals.push(price)
    } else if (EXTRA_WORDS.test(name)) {
      extras.push({
        name,
        price: DISCOUNT_WORDS.test(name) ? -price : price,
      })
    } else if (!SKIP_WORDS.test(name) && price > 0 && name.length >= 2) {
      // With quantity and rate columns, the name is what comes before them,
      // and quantity × rate is a second reading of the amount.
      const qtyRate = QTY_RATE.exec(name)
      const qty = qtyRate ? Number(qtyRate[1]) : null
      const rate = qtyRate ? Number(qtyRate[2].replace(',', '.')) : null
      const itemName = qtyRate ? cleanName(name.slice(0, qtyRate.index)) : name
      items.push({ name: itemName || name, price })
      const readings = new Set(misreads(price))
      if (qty && rate && round2(qty * rate) !== price) {
        readings.add(round2(qty * rate))
      }
      alternatives.push([...readings])
    }
  }

  // The last total line is usually the grand total.
  const total = totals.length ? totals[totals.length - 1] : null
  const extrasSum = extras.reduce((sum, extra) => sum + extra.price, 0)
  // Within rounding: a misread digit is never this small.
  const close = (a: number, b: number) => Math.abs(a - b) <= 1

  // OCR often turns a 0 into a 6 or an 8. When the items don't make the
  // subtotal (or the total less tax), try the other readings of one or two
  // prices, and keep the one combination that adds up.
  const target = subtotal ?? (total !== null ? round2(total - extrasSum) : null)
  if (target !== null && !close(sum(items), target)) {
    const fixed = reconcile(
      items.map((item) => item.price),
      alternatives,
      target,
    )
    if (fixed) fixed.forEach((price, i) => (items[i].price = price))
  }
  const itemsSum = sum(items)

  // Sure only when the numbers agree: the items, plus tax and the like, make
  // the total (or the items make the subtotal).
  const confident =
    items.length > 0 &&
    total !== null &&
    (close(itemsSum + extrasSum, total) ||
      (subtotal !== null &&
        close(itemsSum, subtotal) &&
        close(subtotal + extrasSum, total)))

  return {
    merchant,
    date: readDate(text),
    items,
    extras,
    total,
    confident,
  }
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

function sum(items: { price: number }[]) {
  return round2(items.reduce((total, item) => total + item.price, 0))
}

// Digits OCR mixes up on thermal print, both ways.
const CONFUSED: Record<string, string[]> = {
  '0': ['6', '8', '9'],
  '6': ['0', '5', '8'],
  '8': ['0', '6', '3'],
  '9': ['0'],
  '5': ['6'],
  '3': ['8'],
  '1': ['7'],
  '7': ['1'],
}

/** Prices one misread digit away from `price`. */
export function misreads(price: number): number[] {
  const text = price.toFixed(2)
  const out = new Set<number>()
  for (let i = 0; i < text.length; i++) {
    for (const other of CONFUSED[text[i]] ?? []) {
      const value = Number(text.slice(0, i) + other + text.slice(i + 1))
      if (value > 0 && value !== price) out.add(value)
    }
  }
  return [...out]
}

/**
 * Change at most two prices, to readings from `alternatives`, so that they
 * add up to `target`. Returns null when no change, or more than one, fits:
 * a guess is worse than asking the user.
 */
export function reconcile(
  prices: number[],
  alternatives: number[][],
  target: number,
): number[] | null {
  const base = round2(prices.reduce((a, b) => a + b, 0))
  const fits = (delta: number) => Math.abs(base + delta - target) < 0.005
  const solutions: number[][] = []
  for (let i = 0; i < prices.length; i++) {
    for (const a of alternatives[i] ?? []) {
      const di = a - prices[i]
      if (fits(di)) solutions.push(withPrices(prices, [[i, a]]))
    }
  }
  if (solutions.length === 1) return solutions[0]
  if (solutions.length > 1) return null
  for (let i = 0; i < prices.length; i++) {
    for (const a of alternatives[i] ?? []) {
      for (let j = i + 1; j < prices.length; j++) {
        for (const b of alternatives[j] ?? []) {
          if (fits(a - prices[i] + b - prices[j])) {
            solutions.push(
              withPrices(prices, [
                [i, a],
                [j, b],
              ]),
            )
            if (solutions.length > 1) return null
          }
        }
      }
    }
  }
  return solutions.length === 1 ? solutions[0] : null
}

function withPrices(prices: number[], changes: [number, number][]) {
  const out = [...prices]
  for (const [i, price] of changes) out[i] = price
  return out
}
