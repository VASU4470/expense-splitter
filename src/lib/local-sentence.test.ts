import { parseSentenceLocally } from './local-sentence'

const people = [
  { id: 'me', name: 'Vasanth' },
  { id: 'ravi', name: 'Ravi' },
  { id: 'anu', name: 'Anu' },
  { id: 'kiran', name: 'Kiran Kumar' },
]
const ALL = ['me', 'ravi', 'anu', 'kiran']
const parse = (sentence: string, speaker: string | null = 'me') =>
  parseSentenceLocally(sentence, people, speaker)
const ids = (r: ReturnType<typeof parse>) =>
  r.paidFor.map((p) => p.participantId)

describe('parseSentenceLocally: confident cases', () => {
  it('paid 1240 for dinner with Ravi and Anu', () => {
    const r = parse('paid 1240 for dinner with Ravi and Anu')
    expect(r).toMatchObject({
      title: 'Dinner',
      amount: 1240,
      paidBy: 'me',
      splitMode: 'EVENLY',
      unknownNames: [],
      guessed: [],
      confident: true,
    })
    expect(ids(r)).toEqual(['me', 'ravi', 'anu'])
  })

  it('Hinglish: maine 500 diye chai ke liye sab ke saath', () => {
    const r = parse('maine 500 diye chai ke liye sab ke saath')
    expect(r).toMatchObject({
      title: 'Chai',
      amount: 500,
      paidBy: 'me',
      confident: true,
    })
    expect(ids(r)).toEqual(ALL)
  })

  it('someone else paid: Ravi paid 900 for the cab, split with me', () => {
    const r = parse('Ravi paid 900 for the cab, split with me')
    expect(r).toMatchObject({ title: 'Cab', paidBy: 'ravi', confident: true })
    expect(ids(r)).toEqual(['me', 'ravi'])
  })

  it('reads ₹, commas and k', () => {
    expect(parse('I paid ₹1,240 for dinner with Anu').amount).toBe(1240)
    expect(parse('I paid 2.5k for the hotel with everyone').amount).toBe(2500)
    expect(parse('I paid Rs. 99.50 for snacks with Anu').amount).toBe(99.5)
  })

  it('matches a member by first name', () => {
    const r = parse('I paid 300 for lunch with Kiran')
    expect(ids(r)).toEqual(['me', 'kiran'])
    expect(r.confident).toBe(true)
  })

  it('everyone: I spent 3200 on the electricity bill for everyone', () => {
    const r = parse('I spent 3200 on electricity bill for everyone')
    expect(r.title).toBe('Electricity bill')
    expect(ids(r)).toEqual(ALL)
    expect(r.confident).toBe(true)
  })
})

describe('parseSentenceLocally: not sure, so Claude or the user decides', () => {
  it('flags an unknown name and is not confident', () => {
    const r = parse('paid 750 for movie tickets with Priya and Anu')
    expect(r.unknownNames).toEqual(['Priya'])
    expect(r.confident).toBe(false)
  })

  it('several amounts may be an uneven split', () => {
    const r = parse('groceries 1000, Anu 600 and Kiran 400')
    expect(r.amount).toBe(1000)
    expect(r.confident).toBe(false)
  })

  it('no amount', () => {
    const r = parse('lunch with Anu')
    expect(r.amount).toBeNull()
    expect(r.guessed).toContain('amount')
    expect(r.confident).toBe(false)
  })

  it('nobody named: everyone, as a guess', () => {
    const r = parse('I paid 450 for pizza')
    expect(ids(r)).toEqual(ALL)
    expect(r.guessed).toContain('participants')
    expect(r.confident).toBe(false)
  })

  it('"for Anu" may mean only Anu', () => {
    const r = parse('Ravi paid 2000 petrol for Anu')
    expect(r.confident).toBe(false)
  })

  it('no speaker known and no payer named', () => {
    const r = parse('paid 500 for chai with Ravi', null)
    expect(r.paidBy).toBeNull()
    expect(r.confident).toBe(false)
  })

  it('words it does not handle, such as "only", are left to Claude', () => {
    expect(
      parse('I paid 1000 for dinner with Ravi, beers only Ravi').confident,
    ).toBe(false)
  })
})
