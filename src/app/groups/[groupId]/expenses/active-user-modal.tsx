'use client'

import { linkGroupParticipant } from '@/app/account-actions'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useMediaQuery } from '@/lib/hooks'
import { invitedParticipant } from '@/lib/invites'
import { cn, formatCurrency, getCurrencyFromGroup } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import { AppRouterOutput } from '@/trpc/routers/_app'
import { useLocale, useTranslations } from 'next-intl'
import { ComponentProps, ReactNode, useEffect, useState } from 'react'

export function ActiveUserModal({ groupId }: { groupId: string }) {
  const t = useTranslations('Expenses.ActiveUserModal')
  const [open, setOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const { data: groupData } = trpc.groups.get.useQuery({ groupId })

  const group = groupData?.group
  // A personal invite (?as=<member>) opens with "Hi Priya, is this you?".
  const [invitedId, setInvitedId] = useState<string | null>(null)

  useEffect(() => {
    if (!group) return

    const tempUser = localStorage.getItem(`newGroup-activeUser`)
    const activeUser = localStorage.getItem(`${group.id}-activeUser`)
    if (!tempUser && !activeUser) {
      const as = new URLSearchParams(window.location.search).get('as')
      setInvitedId(invitedParticipant(group.participants, as)?.id ?? null)
      setOpen(true)
    }
  }, [group])

  const invited = group && invitedParticipant(group.participants, invitedId)
  const title = invited ? t('welcomeTitle', { name: invited.name }) : t('title')
  const description = invited
    ? t('welcomeDescription', { group: group.name })
    : t('description')
  const body = (className?: string) =>
    invited ? (
      <InvitedWelcome
        className={className}
        group={group}
        participant={invited}
        close={() => setOpen(false)}
        someoneElse={() => setInvitedId(null)}
      />
    ) : (
      <ActiveUserForm
        className={className}
        group={group}
        close={() => setOpen(false)}
      />
    )

  function updateOpen(open: boolean) {
    if (!group) return

    if (!open && !localStorage.getItem(`${group.id}-activeUser`)) {
      localStorage.setItem(`${group.id}-activeUser`, 'None')
    }
    setOpen(open)
  }

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={updateOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {body()}
          <DialogFooter className="sm:justify-center">
            <p className="text-sm text-center text-muted-foreground">
              {t('footer')}
            </p>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Drawer open={open} onOpenChange={updateOpen}>
      <DrawerContent>
        <DrawerHeader className="text-left">
          <DrawerTitle>{title}</DrawerTitle>
          <DialogDescription>{description}</DialogDescription>
        </DrawerHeader>
        {body('px-4')}
        <DrawerFooter className="pt-2">
          <p className="text-sm text-center text-muted-foreground">
            {t('footer')}
          </p>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}

function ActiveUserForm({
  group,
  close,
  className,
}: ComponentProps<'form'> & {
  group?: AppRouterOutput['groups']['get']['group']
  close: () => void
}) {
  const t = useTranslations('Expenses.ActiveUserModal')
  const [selected, setSelected] = useState('None')

  return (
    <form
      className={cn('grid items-start gap-4', className)}
      onSubmit={(event) => {
        if (!group) return

        event.preventDefault()
        rememberActiveUser(group.id, selected)
        close()
      }}
    >
      <RadioGroup defaultValue="none" onValueChange={setSelected}>
        <div className="flex flex-col gap-4 my-4">
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="none" id="none" />
            <Label htmlFor="none" className="italic font-normal flex-1">
              {t('nobody')}
            </Label>
          </div>
          {group?.participants.map((participant) => (
            <div key={participant.id} className="flex items-center space-x-2">
              <RadioGroupItem value={participant.id} id={participant.id} />
              <Label htmlFor={participant.id} className="flex-1">
                {participant.name}
              </Label>
            </div>
          ))}
        </div>
      </RadioGroup>
      <Button type="submit">{t('save')}</Button>
    </form>
  )
}

/** Remember who you are in this group, here and (signed in) on the server. */
function rememberActiveUser(groupId: string, participantId: string) {
  localStorage.setItem(`${groupId}-activeUser`, participantId)
  // Signed in: the group now sees this person's profile.
  linkGroupParticipant(
    groupId,
    participantId === 'None' || participantId === 'none' ? null : participantId,
  ).catch(() => {})
}

type Group = NonNullable<AppRouterOutput['groups']['get']['group']>

/** "Hi Priya!" for someone who opened their own invite link. */
function InvitedWelcome({
  group,
  participant,
  close,
  someoneElse,
  className,
}: {
  group: Group
  participant: Group['participants'][number]
  close: () => void
  someoneElse: () => void
  className?: string
}) {
  const t = useTranslations('Expenses.ActiveUserModal')
  const { data } = trpc.groups.balances.list.useQuery({ groupId: group.id })
  // In cents. Someone with nothing to settle has no entry.
  const balance = data ? (data.balances[participant.id]?.total ?? 0) : null
  const currency = getCurrencyFromGroup(group)
  const locale = useLocale()
  const values = {
    amount:
      balance === null
        ? ''
        : formatCurrency(currency, Math.abs(balance), locale),
    b: (chunks: ReactNode) => <strong>{chunks}</strong>,
  }

  return (
    <div className={cn('grid gap-4', className)} data-testid="invite-welcome">
      {balance !== null && (
        <p className="rounded-xl bg-muted px-4 py-3 text-sm">
          {balance! <= -1
            ? t.rich('welcomeOwes', values)
            : balance! >= 1
              ? t.rich('welcomeOwed', values)
              : t('welcomeSettled')}
        </p>
      )}
      <Button
        onClick={() => {
          rememberActiveUser(group.id, participant.id)
          close()
        }}
      >
        {t('welcomeConfirm', { name: participant.name })}
      </Button>
      <Button variant="ghost" onClick={someoneElse}>
        {t('welcomeSomeoneElse')}
      </Button>
    </div>
  )
}
