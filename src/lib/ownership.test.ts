import { canManage, hashDevice, isOwner, ownerFields } from './ownership'

const alice = { userId: null, device: hashDevice('alice-browser') }
const bob = { userId: null, device: hashDevice('bob-browser') }

describe('ownership', () => {
  it('lets only the browser that added an expense change it', () => {
    const expense = ownerFields(alice)
    expect(canManage(expense, alice)).toBe(true)
    expect(canManage(expense, bob)).toBe(false)
  })

  it('follows a signed-in person to another device', () => {
    const expense = ownerFields({ userId: 'u1', device: alice.device })
    expect(
      canManage(expense, { userId: 'u1', device: hashDevice('phone') }),
    ).toBe(true)
    expect(canManage(expense, { userId: 'u2', device: bob.device })).toBe(false)
  })

  it('keeps expenses added before owners editable by anyone', () => {
    const legacy = { createdByUserId: null, createdByDevice: null }
    expect(canManage(legacy, bob)).toBe(true)
    expect(isOwner(legacy, bob)).toBe(false)
  })

  it('never matches a viewer without a cookie to an owner without one', () => {
    const expense = { createdByUserId: 'u1', createdByDevice: null }
    expect(canManage(expense, { userId: null, device: null })).toBe(false)
  })

  it('stores only a hash of the cookie', () => {
    expect(hashDevice('token')).toMatch(/^[0-9a-f]{64}$/)
    expect(hashDevice('token')).not.toContain('token')
  })
})
