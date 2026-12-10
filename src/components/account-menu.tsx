'use client'

import { getAccount, signOut } from '@/app/account-actions'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { UserRound } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useState } from 'react'

/** "Sign in", or the signed-in email with "Sign out". Hidden when off. */
export function AccountMenu() {
  const t = useTranslations('SignIn')
  const tp = useTranslations('Profile')
  const [account, setAccount] = useState<{
    enabled: boolean
    email: string | null
  } | null>(null)

  useEffect(() => {
    getAccount()
      .then(setAccount)
      .catch(() => setAccount(null))
  }, [])

  if (!account?.enabled) return null

  if (!account.email) {
    return (
      <Button variant="ghost" size="sm" asChild className="-my-3">
        <Link href="/sign-in">{t('signIn')}</Link>
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="-my-3"
          aria-label={t('account')}
        >
          <UserRound className="w-4 h-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="font-normal text-muted-foreground">
          {t('signedInAs', { email: account.email })}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">{tp('menu')}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            await signOut()
            window.location.assign('/groups')
          }}
        >
          {t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
