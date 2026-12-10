import 'server-only'
import { getCurrentUser } from '@/lib/auth'
import { DEVICE_COOKIE, hashDevice, type Viewer } from '@/lib/ownership'
import { cookies } from 'next/headers'

/** Who is making this request: their account if signed in, and their browser. */
export async function getViewer(): Promise<Viewer> {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value
  const user = await getCurrentUser().catch(() => null)
  return {
    userId: user?.id ?? null,
    device: token ? hashDevice(token) : null,
  }
}
