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
const PRICE_AT_END =
  /^(.*?)[\s:.\-–]*(?:₹|rs\.?|inr|\$|€|£)?\s*(\d{1,3}(?:[,]\d{2,3})+|\d+)(?:[.,](\d{2}))?\s*(?:cr|dr)?$/i
const TOTAL_WORDS =
  /\b(grand\s*total|net\s*total|total\s*amount|amount\s*due|amount\s*payable|bill\s*amount|net\s*amount|total|balance\s*due|to\s*pay)\b/i
const SUBTOTAL_WORDS = /\b(sub\s*-?\s*total|subtotal|item\s*total|gross)\b/i
const EXTRA_WORDS =
  /\b(c?gst|s?gst|igst|vat|tax|cess|service\s*charge|service|svc|tip|delivery|packing|packaging|round\s*off|rounding|discount|offer|coupon|savings?)\b/i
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
      items.push({ name, price })
    }
  }

  // The last total line is usually the grand total.
  const total = totals.length ? totals[totals.length - 1] : null
  const itemsSum = items.reduce((sum, item) => sum + item.price, 0)
  const extrasSum = extras.reduce((sum, extra) => sum + extra.price, 0)
  const close = (a: number, b: number) =>
    Math.abs(a - b) <= Math.max(1, b * 0.01)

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
