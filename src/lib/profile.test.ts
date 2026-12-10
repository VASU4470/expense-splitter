import { profileSchema, UPI_ID, upiPayLink } from './profile'

describe('UPI IDs', () => {
  it('accepts real handles and rejects the rest', () => {
    for (const id of ['ravi@okhdfcbank', '9876543210@ybl', 'anu.k-1@paytm']) {
      expect(UPI_ID.test(id)).toBe(true)
    }
    for (const id of ['ravi', '@ybl', 'ravi@', 'ravi@ybl.com', 'a b@ybl']) {
      expect(UPI_ID.test(id)).toBe(false)
    }
  })

  it('allows leaving the UPI ID empty', () => {
    expect(
      profileSchema.safeParse({ name: 'Ravi', upiId: '', photo: null }).success,
    ).toBe(true)
  })
})

describe('upiPayLink', () => {
  it('fills in payee, amount in rupees and a note', () => {
    const link = upiPayLink({
      upiId: 'ravi@okhdfcbank',
      name: 'Ravi K',
      amount: 1140,
      note: 'Goa trip',
    })
    expect(link).toBe(
      'upi://pay?pa=ravi%40okhdfcbank&pn=Ravi+K&am=1140.00&cu=INR&tn=Goa+trip',
    )
  })
})
