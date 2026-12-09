import { ApplePwaSplash } from '@/app/apple-pwa-splash'
import { AccountMenu } from '@/components/account-menu'
import { Logo } from '@/components/brand/logo'
import { LocaleSwitcher } from '@/components/locale-switcher'
import { ProgressBar } from '@/components/progress-bar'
import { ServiceWorkerRegistration } from '@/components/service-worker-registration'
import { ThemeProvider } from '@/components/theme-provider'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/toaster'
import { Analytics } from '@/lib/analytics/analytics'
import { getAnalyticsConfig } from '@/lib/analytics/config'
import { APP_DESCRIPTION, APP_NAME, BRAND_INK } from '@/lib/brand'
import { effectiveBaseUrl } from '@/lib/env'
import { TRPCProvider } from '@/trpc/client'
import type { Metadata, Viewport } from 'next'
import { NextIntlClientProvider, useTranslations } from 'next-intl'
import { getLocale, getMessages, getTranslations } from 'next-intl/server'
import { Bricolage_Grotesque, Figtree } from 'next/font/google'
import Link from 'next/link'
import { Suspense } from 'react'
import './globals.css'

const displayFont = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
})
const bodyFont = Figtree({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
})

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Homepage')
  return {
    metadataBase: new URL(effectiveBaseUrl),
    title: {
      default: t('metaTitle', { appName: APP_NAME }),
      template: `%s · ${APP_NAME}`,
    },
    description: APP_DESCRIPTION,
    openGraph: {
      title: t('metaTitle', { appName: APP_NAME }),
      description: APP_DESCRIPTION,
      images: `/banner.png`,
      type: 'website',
      url: '/',
    },
    twitter: {
      card: 'summary_large_image',
      images: `/banner.png`,
      title: t('metaTitle', { appName: APP_NAME }),
      description: APP_DESCRIPTION,
    },
    appleWebApp: {
      capable: true,
      title: APP_NAME,
    },
    applicationName: APP_NAME,
    icons: [
      {
        url: '/android-chrome-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        url: '/android-chrome-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  }
}

export const viewport: Viewport = {
  themeColor: BRAND_INK,
}

function Content({ children }: { children: React.ReactNode }) {
  const t = useTranslations()
  return (
    <TRPCProvider>
      <header className="fixed top-0 left-0 right-0 h-16 z-50 border-b bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-screen-md items-center justify-between px-4">
          <Link
            href="/"
            className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Logo className="text-xl" />
          </Link>
          <nav aria-label="Menu">
            <ul className="flex items-center gap-1 text-sm">
              <li>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/groups">{t('Header.groups')}</Link>
                </Button>
              </li>
              <li>
                <LocaleSwitcher />
              </li>
              <li>
                <ThemeToggle />
              </li>
              <li>
                <AccountMenu />
              </li>
            </ul>
          </nav>
        </div>
      </header>

      <div className="pt-16 flex-1 flex flex-col">{children}</div>

      <footer className="mt-16 border-t">
        <div className="mx-auto flex max-w-screen-md flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <Logo className="text-lg" />
          <p>
            {t('Footer.madeIn')}{' '}
            {t.rich('Footer.builtBy', {
              author: (txt) => <>{txt}</>,
              source: (txt) => (
                <a
                  href="https://github.com/spliit-app/spliit"
                  target="_blank"
                  rel="noopener"
                  className="underline decoration-primary decoration-2 underline-offset-4"
                >
                  {txt}
                </a>
              ),
            })}
          </p>
        </div>
      </footer>
      <Toaster />
    </TRPCProvider>
  )
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = await getLocale()
  const messages = await getMessages()
  const analyticsConfig = await getAnalyticsConfig()
  return (
    <html
      lang={locale}
      dir={['ar', 'he'].includes(locale) ? 'rtl' : 'ltr'}
      suppressHydrationWarning
    >
      <ApplePwaSplash icon="/logo-with-text.png" color={BRAND_INK} />
      <body
        className={`${displayFont.variable} ${bodyFont.variable} min-h-[100dvh] flex flex-col items-stretch bg-background antialiased`}
      >
        <NextIntlClientProvider messages={messages}>
          {/* Rendered inside the provider because it reads translations via
              `useTranslations`, which needs NextIntlClientProvider in its
              ancestor tree. */}
          <ServiceWorkerRegistration />
          <Analytics config={analyticsConfig}>
            <ThemeProvider
              attribute="class"
              defaultTheme="system"
              enableSystem
              disableTransitionOnChange
            >
              <Suspense>
                <ProgressBar />
              </Suspense>
              <Content>{children}</Content>
            </ThemeProvider>
          </Analytics>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
