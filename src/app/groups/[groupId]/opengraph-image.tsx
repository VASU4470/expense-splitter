import { cached } from '@/app/cached-functions'
import { APP_NAME, BRAND_INK, BRAND_MARIGOLD } from '@/lib/brand'
import { memberSummary } from '@/lib/invites'
import { ImageResponse } from 'next/og'

// The card WhatsApp, Telegram and others show under an invite link: the
// group's name and who is in it, instead of the generic app banner. Anyone
// who has the link can already open the group, so this shows nothing more.
export const alt = `A group on ${APP_NAME}`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

type Props = { params: Promise<{ groupId: string }> }

export default async function GroupPreviewImage({ params }: Props) {
  const { groupId } = await params
  const group = await cached.getGroup(groupId).catch(() => null)
  const names = group?.participants.map((p) => p.name) ?? []
  const title = group?.name ?? APP_NAME
  const people = names.length
    ? `${names.length} ${names.length === 1 ? 'person' : 'people'}: ${memberSummary(names)}`
    : 'Split costs with friends'

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        background: '#FBF7EF',
        color: BRAND_INK,
        borderBottom: `24px solid ${BRAND_MARIGOLD}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <svg width="72" height="72" viewBox="0 0 48 48">
          <g
            fill="none"
            stroke={BRAND_MARIGOLD}
            strokeLinecap="round"
            strokeWidth="5.5"
          >
            <path d="M24 44C24.3 36 24 29 23.6 24.5 22.6 15.2 17.4 9.2 10.2 7.6" />
            <path d="M23.6 24.5C24.8 14.8 30.4 8.8 38.4 6.9" />
          </g>
          <circle cx="9.6" cy="7.5" r="4.6" fill={BRAND_MARIGOLD} />
          <circle cx="38.8" cy="6.8" r="4.6" fill={BRAND_MARIGOLD} />
        </svg>
        <div style={{ fontSize: 44, fontWeight: 700 }}>{APP_NAME}</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: 34, opacity: 0.7 }}>
          {group ? "You're invited to split costs in" : ''}
        </div>
        <div
          style={{
            fontSize: title.length > 28 ? 72 : 96,
            fontWeight: 800,
            lineHeight: 1.05,
            // Satori needs a line clamp spelled out to cut long names.
            display: 'block',
            lineClamp: 2,
          }}
        >
          {title}
        </div>
        <div style={{ fontSize: 34, opacity: 0.8 }}>{people}</div>
      </div>

      <div style={{ fontSize: 28, opacity: 0.7 }}>
        No ads, no sign-up. Settle up over UPI.
      </div>
    </div>,
    size,
  )
}
