'use client'

import { getProfile, saveProfile } from '@/app/account-actions'
import { Avatar } from '@/components/avatar'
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
import { useToast } from '@/components/ui/use-toast'
import { PROFILE_PHOTO_MAX, UPI_ID } from '@/lib/profile'
import { shrinkImageToDataUrl } from '@/lib/shrink-image'
import { Camera, Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>

export function ProfileForm() {
  const t = useTranslations('Profile')
  const { toast } = useToast()
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    getProfile()
      .then(setProfile)
      .catch(() => setProfile(null))
  }, [])

  if (profile === undefined) return null
  if (profile === null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
          <CardDescription>{t('signInFirst')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/sign-in">{t('signIn')}</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const upiInvalid =
    profile.upiId.trim() !== '' && !UPI_ID.test(profile.upiId.trim())

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-5"
          onSubmit={async (event) => {
            event.preventDefault()
            if (upiInvalid) return
            setSaving(true)
            const ok = await saveProfile({
              name: profile.name,
              upiId: profile.upiId.trim(),
              photo: profile.photo,
            }).catch(() => false)
            setSaving(false)
            toast(
              ok
                ? { title: t('saved') }
                : { title: t('failed'), variant: 'destructive' },
            )
          }}
        >
          <div className="flex items-center gap-4">
            <Avatar
              name={profile.name || profile.email}
              photo={profile.photo}
              className="h-20 w-20 text-2xl"
            />
            <div className="flex flex-col gap-2">
              <input
                ref={photoInput}
                type="file"
                accept="image/*"
                className="hidden"
                data-testid="profile-photo-input"
                onChange={async (event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  try {
                    const photo = await shrinkImageToDataUrl(file, {
                      maxSide: 256,
                      maxLength: PROFILE_PHOTO_MAX,
                      square: true,
                    })
                    setProfile({ ...profile, photo })
                  } catch {
                    toast({ title: t('photoFailed'), variant: 'destructive' })
                  }
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => photoInput.current?.click()}
              >
                <Camera className="w-4 h-4 mr-2" />
                {profile.photo ? t('changePhoto') : t('addPhoto')}
              </Button>
              {profile.photo && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setProfile({ ...profile, photo: null })}
                >
                  {t('removePhoto')}
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-name">{t('name')}</Label>
            <Input
              id="profile-name"
              value={profile.name}
              maxLength={60}
              placeholder={t('namePlaceholder')}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-upi">{t('upi')}</Label>
            <Input
              id="profile-upi"
              value={profile.upiId}
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="yourname@okhdfcbank"
              aria-invalid={upiInvalid}
              onChange={(e) =>
                setProfile({ ...profile, upiId: e.target.value })
              }
            />
            <p
              className={
                upiInvalid
                  ? 'text-sm text-destructive'
                  : 'text-sm text-muted-foreground'
              }
            >
              {upiInvalid ? t('upiInvalid') : t('upiHelp')}
            </p>
          </div>

          <p className="text-sm text-muted-foreground">
            {t('privacy', { email: profile.email })}
          </p>

          <div>
            <Button type="submit" disabled={saving || upiInvalid}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {t('save')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
