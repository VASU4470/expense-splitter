'use client'

import { isAfterSunset, nextSunChange, placeFromTimeZone } from '@/lib/sun'
import { useTheme } from 'next-themes'
import { useCallback, useEffect, useSyncExternalStore } from 'react'

/**
 * The theme the person picked. `sun` (the default) is light by day and dark
 * after sunset; next-themes then stores the light or dark it resolved to.
 */
export type ThemeMode = 'sun' | 'light' | 'dark' | 'system'

const KEY = 'theme-mode'
const listeners = new Set<() => void>()

function readMode(): ThemeMode {
  const value = localStorage.getItem(KEY)
  return value === 'light' || value === 'dark' || value === 'system'
    ? value
    : 'sun'
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function sunTheme(now = new Date()) {
  const place = placeFromTimeZone(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    -now.getTimezoneOffset(),
  )
  return isAfterSunset(now, place) ? 'dark' : 'light'
}

export function useThemeMode() {
  const { setTheme } = useTheme()
  const mode = useSyncExternalStore(subscribe, readMode, () => 'sun' as const)

  const setMode = useCallback(
    (next: ThemeMode) => {
      localStorage.setItem(KEY, next)
      setTheme(next === 'sun' ? sunTheme() : next)
      listeners.forEach((listener) => listener())
    },
    [setTheme],
  )

  return { mode, setMode }
}

/**
 * In `sun` mode, switch between light and dark at sunrise and sunset, and
 * when the app comes back to the foreground.
 */
export function useSunTheme() {
  const { setTheme } = useTheme()
  const { mode } = useThemeMode()

  useEffect(() => {
    // Read storage, not `mode`: on the first render after hydration `mode`
    // is still the server's guess.
    if (readMode() !== 'sun') return
    let timer: ReturnType<typeof setTimeout> | undefined
    const apply = () => {
      const now = new Date()
      setTheme(sunTheme(now))
      clearTimeout(timer)
      const place = placeFromTimeZone(
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        -now.getTimezoneOffset(),
      )
      const next = nextSunChange(now, place)
      // Check again at the next sunrise or sunset (and at least hourly, as
      // timers drift while a phone sleeps).
      const wait = next
        ? Math.min(next.getTime() - now.getTime() + 1000, 3600e3)
        : 3600e3
      timer = setTimeout(apply, Math.max(wait, 1000))
    }
    apply()
    const onVisible = () => {
      if (document.visibilityState === 'visible') apply()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [mode, setTheme])
}
