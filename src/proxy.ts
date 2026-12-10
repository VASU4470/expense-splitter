import { DEVICE_COOKIE, DEVICE_COOKIE_MAX_AGE_S } from '@/lib/device-cookie'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Give every browser a random `device` cookie, so the app knows who added an
 * expense and lets only them change it (see src/lib/ownership.ts). The
 * cookie is renewed on each visit so it never runs out for regular users.
 */
export function proxy(request: NextRequest) {
  const existing = request.cookies.get(DEVICE_COOKIE)?.value
  const token =
    existing && /^[A-Za-z0-9_-]{32,64}$/.test(existing)
      ? existing
      : base64url(crypto.getRandomValues(new Uint8Array(32)))

  // Pass it on to this same request too, so a first visit that saves an
  // expense straight away is already known.
  const headers = new Headers(request.headers)
  if (token !== existing) {
    request.cookies.set(DEVICE_COOKIE, token)
    headers.set('cookie', request.cookies.toString())
  }
  const response = NextResponse.next({ request: { headers } })
  response.cookies.set(DEVICE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DEVICE_COOKIE_MAX_AGE_S,
  })
  return response
}

function base64url(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const config = {
  // Pages and the API; not static files, images or the service worker.
  matcher: [
    '/((?!_next/static|_next/image|ocr/|favicon.ico|sw.js|manifest.webmanifest|.*\\.(?:png|svg|jpg|jpeg|webp|ico|js|css|wasm|onnx|tar|gz|txt)$).*)',
  ],
}
