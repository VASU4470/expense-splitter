import {
  isAfterSunset,
  nextSunChange,
  placeFromTimeZone,
  sunTimes,
} from './sun'

const chennai = { lat: 13.08, lng: 80.27 }

describe('sunTimes', () => {
  it('finds sunrise and sunset in Chennai within a few minutes', () => {
    // 10 Dec 2026: sunrise about 06:20 IST (00:50 UTC), sunset about 17:42 IST (12:12 UTC).
    const times = sunTimes(new Date('2026-12-10T06:00:00Z'), chennai)!
    expect(times.sunrise.toISOString()).toMatch(/^2026-12-10T00:(4\d|5\d)/)
    expect(times.sunset.toISOString()).toMatch(/^2026-12-10T12:(0\d|1\d)/)
  })

  it('returns null when the sun does not set', () => {
    expect(
      sunTimes(new Date('2026-06-21T12:00:00Z'), { lat: 78, lng: 15 }),
    ).toBeNull()
  })
})

describe('isAfterSunset', () => {
  it('is day at noon and night at 9 pm India time', () => {
    expect(isAfterSunset(new Date('2026-12-10T06:30:00Z'), chennai)).toBe(false)
    expect(isAfterSunset(new Date('2026-12-10T15:30:00Z'), chennai)).toBe(true)
    // 3 am IST is still night.
    expect(isAfterSunset(new Date('2026-12-10T21:30:00Z'), chennai)).toBe(true)
  })

  it('handles places whose local day straddles two UTC days', () => {
    const la = placeFromTimeZone('America/Los_Angeles', -480)
    // 3 pm in Los Angeles is 23:00 UTC.
    expect(isAfterSunset(new Date('2026-12-10T23:00:00Z'), la)).toBe(false)
    // 8 pm in Los Angeles is 04:00 UTC the next day.
    expect(isAfterSunset(new Date('2026-12-11T04:00:00Z'), la)).toBe(true)
  })
})

describe('placeFromTimeZone', () => {
  it('knows India, and guesses others from the UTC offset', () => {
    expect(placeFromTimeZone('Asia/Kolkata', 330).lng).toBeCloseTo(78.5)
    expect(placeFromTimeZone('Africa/Nairobi', 180)).toEqual({
      lat: 20,
      lng: 45,
    })
  })
})

describe('nextSunChange', () => {
  it('is the coming sunset during the day', () => {
    const next = nextSunChange(new Date('2026-12-10T06:00:00Z'), chennai)!
    expect(next.toISOString()).toMatch(/^2026-12-10T12:/)
  })
})
