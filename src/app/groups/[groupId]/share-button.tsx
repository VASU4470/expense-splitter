'use client'

import { CopyButton } from '@/components/copy-button'
import { ShareQrCodeDialog } from '@/components/share-qr-code-dialog'
import { ShareUrlButton } from '@/components/share-url-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useActiveUser, useBaseUrl } from '@/lib/hooks'
import { inviteMessage, inviteUrl } from '@/lib/invites'
import { AppRouterOutput } from '@/trpc/routers/_app'
import { MessageCircle, Share, UserPlus } from 'lucide-react'
import { useTranslations } from 'next-intl'

type Props = {
  group: NonNullable<AppRouterOutput['groups']['get']['group']>
}

function whatsappHref(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function ShareButton({ group }: Props) {
  const t = useTranslations('Share')
  const baseUrl = useBaseUrl()
  const activeUserId = useActiveUser(group.id)
  const me = group.participants.find((p) => p.id === activeUserId)
  const others = group.participants.filter((p) => p.id !== me?.id)

  const url = baseUrl && inviteUrl(baseUrl, group.id)
  const groupMessage =
    url && inviteMessage({ groupName: group.name, url, fromName: me?.name })

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          title={t('title')}
          size="icon"
          variant="secondary"
          className="flex-shrink-0"
          data-testid="share-button"
        >
          <Share className="w-4 h-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="[&_p]:text-sm flex flex-col gap-3 w-[22rem] max-w-[calc(100vw-2rem)]"
      >
        <p>{t('description')}</p>
        {url && groupMessage && (
          <>
            <Button asChild className="w-full">
              <a
                href={whatsappHref(groupMessage)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="invite-group-whatsapp"
              >
                <MessageCircle className="w-4 h-4 mr-2" />
                {t('whatsappGroup')}
              </a>
            </Button>
            <div className="flex gap-2">
              <Input className="flex-1" defaultValue={url} readOnly />
              <CopyButton text={url} title={t('copyLink')} />
              <ShareUrlButton
                text={groupMessage}
                url={url}
                title={t('shareLink')}
              />
              <ShareQrCodeDialog url={url} groupName={group.name} />
            </div>
          </>
        )}

        {baseUrl && others.length > 0 && (
          <div className="flex flex-col gap-2 border-t pt-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <UserPlus className="w-4 h-4" />
              {t('invitePeople')}
            </div>
            <p className="text-muted-foreground">{t('invitePeopleHelp')}</p>
            <ul className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
              {others.map((participant) => {
                const personalUrl = inviteUrl(baseUrl, group.id, participant.id)
                const message = inviteMessage({
                  groupName: group.name,
                  url: personalUrl,
                  toName: participant.name,
                  fromName: me?.name,
                })
                return (
                  <li
                    key={participant.id}
                    className="flex items-center gap-2"
                    data-testid="invite-person"
                    data-url={personalUrl}
                  >
                    <span className="flex-1 truncate text-sm">
                      {participant.name}
                    </span>
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      title={t('whatsappPerson', { name: participant.name })}
                    >
                      <a
                        href={whatsappHref(message)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    </Button>
                    <CopyButton
                      text={message}
                      title={t('copyInvite', { name: participant.name })}
                    />
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <p className="text-muted-foreground">{t('privacy')}</p>
      </PopoverContent>
    </Popover>
  )
}
