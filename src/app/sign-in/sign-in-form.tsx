'use client'

import { requestSignInLink } from '@/app/account-actions'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, MailCheck } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { FormEvent, useState } from 'react'

export function SignInForm() {
  const t = useTranslations('SignIn')
  const [email, setEmail] = useState('')
  const [state, setState] = useState<
    'idle' | 'sending' | 'sent' | 'invalid' | 'tooMany' | 'failed'
  >('idle')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setState('sending')
    try {
      setState(await requestSignInLink(email))
    } catch {
      setState('failed')
    }
  }

  if (state === 'sent') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
          <MailCheck className="w-10 h-10 text-foreground" />
          <h1 className="text-xl font-semibold">{t('checkEmail')}</h1>
          <p className="text-muted-foreground">
            {t('sentTo', { email: email.trim() })}
          </p>
          <Button variant="link" onClick={() => setState('idle')}>
            {t('useAnother')}
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">{t('emailLabel')}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              className="text-base"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {['invalid', 'tooMany', 'failed'].includes(state) && (
            <p className="text-sm text-destructive" role="alert">
              {t(`errors.${state}`)}
            </p>
          )}
          <Button type="submit" disabled={state === 'sending'}>
            {state === 'sending' && (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            )}
            {t('send')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('privacy')}</p>
        </form>
      </CardContent>
    </Card>
  )
}
