import { parseReceiptText } from './receipt-text'

describe('parseReceiptText', () => {
  it('reads a restaurant bill whose numbers add up', () => {
    const r = parseReceiptText(`TOIT BREWPUB
Indiranagar · Table 12
Date: 08/12/2026  Time 21:14
Margherita pizza     480.00
Pepperoni pizza      560.00
Beer x2              600.00
Garlic bread         220.00
Sub Total           1860.00
CGST 2.5%             46.50
SGST 2.5%             46.50
Service charge        93.00
Grand Total         2046.00
Paid by UPI         2046.00
Thank you!`)
    expect(r).toEqual({
      merchant: 'TOIT BREWPUB',
      date: '2026-12-08',
      items: [
        { name: 'Margherita pizza', price: 480 },
        { name: 'Pepperoni pizza', price: 560 },
        { name: 'Beer x2', price: 600 },
        { name: 'Garlic bread', price: 220 },
      ],
      extras: [
        { name: 'CGST 2.5%', price: 46.5 },
        { name: 'SGST 2.5%', price: 46.5 },
        { name: 'Service charge', price: 93 },
      ],
      total: 2046,
      confident: true,
    })
  })

  it('reads ₹, Rs and Indian digit grouping, and subtracts discounts', () => {
    const r = parseReceiptText(`More Supermarket
Atta 5kg           ₹ 1,250
Toor dal           Rs 180
Discount            50
TOTAL              ₹1,380`)
    expect(r.items.map((i) => i.price)).toEqual([1250, 180])
    expect(r.extras).toEqual([{ name: 'Discount', price: -50 }])
    expect(r.total).toBe(1380)
    expect(r.confident).toBe(true)
  })

  it('is not confident when a line was misread', () => {
    // OCR read 480 as 430: the items no longer make the total.
    const r = parseReceiptText(`Cafe
Pizza 430
Coke 60
Total 540`)
    expect(r.items).toHaveLength(2)
    expect(r.confident).toBe(false)
  })

  it('is not confident without a total or without items', () => {
    expect(parseReceiptText('Pizza 480\nCoke 60').confident).toBe(false)
    expect(parseReceiptText('Total 540').confident).toBe(false)
    expect(parseReceiptText('').items).toEqual([])
  })

  it('skips payment and reference lines', () => {
    const r = parseReceiptText(`Shop
Bill No 10234
Phone 9876543210
Tea 20
Cash 100
Change 80
Total 20`)
    expect(r.items).toEqual([{ name: 'Tea', price: 20 }])
    expect(r.confident).toBe(true)
  })
})
