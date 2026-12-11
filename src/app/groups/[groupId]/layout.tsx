import { cached } from '@/app/cached-functions'
import { APP_NAME } from '@/lib/brand'
import { memberSummary } from '@/lib/invites'
import { Metadata } from 'next'
import { PropsWithChildren } from 'react'
import { GroupLayoutClient } from './layout.client'

type Props = {
  params: Promise<{
    groupId: string
  }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { groupId } = await params
  const group = await cached.getGroup(groupId)

  if (!group) return { title: '' }

  // What a chat app shows under an invite link (the image is ./opengraph-image).
  const title = `Join "${group.name}" on ${APP_NAME}`
  const description = `Split costs with ${memberSummary(
    group.participants.map((p) => p.name),
  )}. See who owes whom and settle up. No sign-up needed.`
  return {
    title: {
      default: group.name,
      template: `%s · ${group.name} · ${APP_NAME}`,
    },
    openGraph: { title, description, type: 'website', siteName: APP_NAME },
    twitter: { card: 'summary_large_image', title, description },
    // Groups are private to whoever has the link.
    robots: { index: false, follow: false },
  }
}

export default async function GroupLayout({
  children,
  params,
}: PropsWithChildren<Props>) {
  const { groupId } = await params
  return <GroupLayoutClient groupId={groupId}>{children}</GroupLayoutClient>
}
