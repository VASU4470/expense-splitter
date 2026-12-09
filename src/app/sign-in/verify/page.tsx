import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { VerifyForm } from './verify-form'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const t = await getTranslations('SignIn')
  return { title: t('title') }
}

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  if (!(await getRuntimeFeatureFlags()).enableEmailSignIn) notFound()
  const { token } = await searchParams
  return (
    <main className="flex-1 max-w-md w-full mx-auto px-4 py-10">
      <VerifyForm token={token ?? ''} />
    </main>
  )
}
