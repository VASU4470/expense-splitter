import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { SignInForm } from './sign-in-form'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const t = await getTranslations('SignIn')
  return { title: t('title') }
}

export default async function SignInPage() {
  if (!(await getRuntimeFeatureFlags()).enableEmailSignIn) notFound()
  return (
    <main className="flex-1 max-w-md w-full mx-auto px-4 py-10">
      <SignInForm />
    </main>
  )
}
