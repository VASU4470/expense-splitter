import { getRuntimeFeatureFlags } from '@/lib/featureFlags'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { SnapAndSplit } from './snap-and-split'

// Render at request time, so the flags reflect the running environment.
export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const t = await getTranslations('SnapSplit')
  return { title: t('title') }
}

export default async function SnapAndSplitPage() {
  const { enableSnapSplit, enableExpenseDocuments } =
    await getRuntimeFeatureFlags()
  if (!enableSnapSplit) notFound()
  return <SnapAndSplit enableExpenseDocuments={enableExpenseDocuments} />
}
