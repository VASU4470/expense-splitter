'use client'

import { cn } from '@/lib/utils'
import {
  Activity,
  BarChart3,
  Info,
  Receipt,
  Scale,
  Settings,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ComponentType } from 'react'

type Props = {
  groupId: string
}

export function GroupTabs({ groupId }: Props) {
  const t = useTranslations()
  const pathname = usePathname()
  const value =
    pathname.replace(/\/groups\/[^\/]+\/([^/]+).*/, '$1') || 'expenses'

  const tabs: { value: string; label: string; Icon: ComponentType<any> }[] = [
    { value: 'expenses', label: t('Expenses.title'), Icon: Receipt },
    { value: 'balances', label: t('Balances.title'), Icon: Scale },
    { value: 'information', label: t('Information.title'), Icon: Info },
    { value: 'stats', label: t('Stats.title'), Icon: BarChart3 },
    { value: 'activity', label: t('Activity.title'), Icon: Activity },
    { value: 'edit', label: t('Settings.title'), Icon: Settings },
  ]

  return (
    <nav
      aria-label={t('Groups.tabsLabel')}
      className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map(({ value: tab, label, Icon }) => {
        const active = tab === value
        return (
          <Link
            key={tab}
            href={`/groups/${groupId}/${tab}`}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
