import {
  invitedParticipant,
  inviteMessage,
  inviteUrl,
  memberSummary,
} from './invites'

describe('inviteUrl', () => {
  it('links to the group for everyone', () => {
    expect(inviteUrl('https://split.example', 'g1')).toBe(
      'https://split.example/groups/g1/expenses?ref=share',
    )
  })

  it('names the member in a personal invite', () => {
    expect(inviteUrl('https://split.example/', 'g1', 'p 2')).toBe(
      'https://split.example/groups/g1/expenses?ref=invite&as=p+2',
    )
  })
})

describe('inviteMessage', () => {
  it('greets the person and says who added them', () => {
    const text = inviteMessage({
      groupName: 'Goa trip',
      url: 'https://x/g',
      toName: 'Priya',
      fromName: 'Vasanth',
    })
    expect(text).toMatch(/^Hi Priya! Vasanth added you to "Goa trip"/)
    expect(text.endsWith('\nhttps://x/g')).toBe(true)
  })

  it('works for the whole group', () => {
    const text = inviteMessage({ groupName: 'Flat', url: 'https://x/g' })
    expect(text).toMatch(/^You've been added to "Flat"/)
  })
})

describe('invitedParticipant', () => {
  const people = [{ id: 'a' }, { id: 'b' }]
  it('finds the member', () => {
    expect(invitedParticipant(people, 'b')).toEqual({ id: 'b' })
  })
  it('ignores a missing or foreign id', () => {
    expect(invitedParticipant(people, null)).toBeUndefined()
    expect(invitedParticipant(people, 'zzz')).toBeUndefined()
  })
})

describe('memberSummary', () => {
  it('lists a few names', () => {
    expect(memberSummary([])).toBe('')
    expect(memberSummary(['Asha'])).toBe('Asha')
    expect(memberSummary(['Asha', 'Ravi'])).toBe('Asha and Ravi')
    expect(memberSummary(['Asha', 'Ravi', 'Meena'])).toBe(
      'Asha, Ravi and Meena',
    )
  })
  it('counts the rest', () => {
    expect(memberSummary(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more')
  })
})
