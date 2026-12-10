/**
 * Sunrise and sunset, for the theme that is light by day and dark after
 * sunset. The app has no location permission, so the place comes from the
 * device's time zone: close enough for a colour scheme (minutes, not hours).
 */

export type Place = { lat: number; lng: number }

const RAD = Math.PI / 180

/**
 * Sunrise and sunset on the given day (the UTC calendar day of `date`) at
 * `place`, using NOAA's simplified solar equations. Returns null in polar
 * day or night, when the sun does not rise or set.
 */
export function sunTimes(
  date: Date,
  { lat, lng }: Place,
): { sunrise: Date; sunset: Date } | null {
  const dayStart = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  )
  const dayOfYear =
    Math.floor((dayStart - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5) + 1
  // Fractional year, in radians, at noon.
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 1)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g))
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g)
  // The sun's centre 0.833° below the horizon: refraction and its radius.
  const cosHa =
    Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(decl)) -
    Math.tan(lat * RAD) * Math.tan(decl)
  if (cosHa < -1 || cosHa > 1) return null
  const ha = Math.acos(cosHa) / RAD
  const minutes = (sign: 1 | -1) => 720 - 4 * (lng + sign * ha) - eqTime
  return {
    sunrise: new Date(dayStart + minutes(1) * 60e3),
    sunset: new Date(dayStart + minutes(-1) * 60e3),
  }
}

// A representative city for common time zones. Others fall back to the
// longitude their UTC offset implies.
const ZONES: Record<string, Place> = {
  'Asia/Kolkata': { lat: 17.4, lng: 78.5 },
  'Asia/Calcutta': { lat: 17.4, lng: 78.5 },
  'Asia/Colombo': { lat: 6.9, lng: 79.9 },
  'Asia/Dubai': { lat: 25.2, lng: 55.3 },
  'Asia/Singapore': { lat: 1.35, lng: 103.8 },
  'Asia/Kuala_Lumpur': { lat: 3.1, lng: 101.7 },
  'Asia/Tokyo': { lat: 35.7, lng: 139.7 },
  'Asia/Shanghai': { lat: 31.2, lng: 121.5 },
  'Asia/Hong_Kong': { lat: 22.3, lng: 114.2 },
  'Europe/London': { lat: 51.5, lng: -0.1 },
  'Europe/Berlin': { lat: 52.5, lng: 13.4 },
  'Europe/Paris': { lat: 48.9, lng: 2.35 },
  'Europe/Amsterdam': { lat: 52.4, lng: 4.9 },
  'America/New_York': { lat: 40.7, lng: -74 },
  'America/Chicago': { lat: 41.9, lng: -87.6 },
  'America/Denver': { lat: 39.7, lng: -105 },
  'America/Los_Angeles': { lat: 34.05, lng: -118.2 },
  'America/Toronto': { lat: 43.7, lng: -79.4 },
  'Australia/Sydney': { lat: -33.9, lng: 151.2 },
  'Australia/Melbourne': { lat: -37.8, lng: 145 },
}

/** Where the device probably is, from its time zone. */
export function placeFromTimeZone(
  timeZone: string | undefined,
  utcOffsetMinutes: number,
): Place {
  if (timeZone && ZONES[timeZone]) return ZONES[timeZone]
  return { lat: 20, lng: Math.max(-180, Math.min(180, utcOffsetMinutes / 4)) }
}

/** Whether it is between sunset and sunrise at `place`. */
export function isAfterSunset(now: Date, place: Place) {
  const times = sunTimes(now, place)
  if (!times) {
    // Polar day or night: dark in the local winter half of the year.
    const month = now.getUTCMonth()
    const summer =
      place.lat >= 0 ? month >= 3 && month <= 8 : month <= 2 || month >= 9
    return !summer
  }
  // The local day can straddle two UTC days: compare with yesterday's,
  // today's and tomorrow's times so the boundary is right everywhere.
  const t = now.getTime()
  for (const offset of [-1, 0, 1]) {
    const day = sunTimes(new Date(t + offset * 864e5), place)
    if (day && t >= day.sunrise.getTime() && t < day.sunset.getTime()) {
      return false
    }
  }
  return true
}

/** The next time the sun rises or sets, so the theme can switch then. */
export function nextSunChange(now: Date, place: Place): Date | null {
  const t = now.getTime()
  let next: number | null = null
  for (const offset of [-1, 0, 1, 2]) {
    const day = sunTimes(new Date(t + offset * 864e5), place)
    if (!day) continue
    for (const time of [day.sunrise.getTime(), day.sunset.getTime()]) {
      if (time > t && (next === null || time < next)) next = time
    }
  }
  return next === null ? null : new Date(next)
}
