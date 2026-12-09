'use client'

import { completeSignIn } from '@/app/account-actions'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useState } from 'react'

/**
 * Signing in takes a button press rather than happening when the link is
 * opened: mail scanners open links in emails, and would use the link up.
 */
export function VerifyForm({ token }: { token: string }) {
  const t = useTranslations('SignIn')
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle')

  const signIn = async () => {
    setState('working')
    try {
      if (await completeSignIn(token)) {
        // A full load, so the header and the group list see the new session.
        window.location.assign('/groups')
        return
      }
    } catch {}
    setState('failed')
  }

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
        {state === 'failed' || !token ? (
          <>
            <h1 className="text-xl font-semibold">{t('linkFailed')}</h1>
            <p className="text-muted-foreground">{t('linkFailedHint')}</p>
            <Button asChild>
              <Link href="/sign-in">{t('sendNew')}</Link>
            </Button>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold">{t('confirmTitle')}</h1>
            <Button onClick={signIn} disabled={state === 'working'}>
              {state === 'working' && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              {t('confirm')}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}
