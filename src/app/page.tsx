import { LogoMark } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { TrackPage } from '@/lib/analytics/track-page'
import { APP_NAME } from '@/lib/brand'
import { Camera, MessageSquareText, Scale } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

// FIX for https://github.com/vercel/next.js/issues/58615
// export const dynamic = 'force-dynamic'

export default function HomePage() {
  const t = useTranslations('Homepage')
  const strong = (chunks: React.ReactNode) => <strong>{chunks}</strong>
  return (
    <main className="mx-auto w-full max-w-screen-md px-4">
      <TrackPage path="/" />
      <section className="grid gap-10 py-12 md:grid-cols-[1.1fr_1fr] md:items-center md:py-20">
        <div className="flex flex-col items-start gap-5">
          <LogoMark className="h-14 w-14" />
          <h1 className="text-4xl font-extrabold leading-[1.05] sm:text-5xl">
            {t.rich('title', { strong })}
          </h1>
          <p className="max-w-[34rem] text-lg leading-relaxed text-muted-foreground">
            {t.rich('description', { strong, appName: APP_NAME })}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/groups/create">{t('button.create')}</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/groups">{t('button.groups')}</Link>
            </Button>
          </div>
        </div>

        {/* A sample group, so the first screen shows what the app gives you. */}
        <div
          aria-hidden="true"
          className="rounded-[var(--radius)] border border-b-4 border-b-primary bg-card p-5 md:rotate-[1.5deg]"
        >
          <div className="flex items-baseline justify-between">
            <span className="font-display text-xl font-bold">
              {t('example.group')}
            </span>
            <span className="text-sm text-muted-foreground">
              {t('example.people')}
            </span>
          </div>
          <div className="mt-6 text-sm text-muted-foreground">
            {t('example.spent')}
          </div>
          <div className="amount text-4xl font-bold">₹58,154</div>
          <div className="mt-5 flex items-center justify-between rounded-xl bg-gain-soft px-4 py-3">
            <span className="text-sm font-medium">
              {t('example.youGetBack')}
            </span>
            <span className="amount text-lg font-bold text-gain">₹4,680</span>
          </div>
          <div className="mt-2 flex items-center justify-between rounded-xl bg-muted px-4 py-3">
            <span className="text-sm">{t('example.settle')}</span>
            <span className="amount font-semibold">₹13,058</span>
          </div>
        </div>
      </section>

      <section className="grid gap-6 border-t py-10 sm:grid-cols-3">
        {[
          { Icon: MessageSquareText, text: t('points.type') },
          { Icon: Camera, text: t('points.snap') },
          { Icon: Scale, text: t('points.settle') },
        ].map(({ Icon, text }) => (
          <div key={text} className="flex gap-3 sm:flex-col">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent">
              <Icon className="h-5 w-5" />
            </span>
            <p className="text-sm leading-relaxed">{text}</p>
          </div>
        ))}
      </section>
    </main>
  )
}
