/** The random per-browser cookie that tells who added an expense. */
export const DEVICE_COOKIE = 'device'
/** Browsers cap cookies at 400 days; the proxy renews it on every visit. */
export const DEVICE_COOKIE_MAX_AGE_S = 400 * 24 * 60 * 60
