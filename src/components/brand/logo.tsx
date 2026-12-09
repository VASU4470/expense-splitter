import { APP_NAME } from '@/lib/brand'
import { cn } from '@/lib/utils'

// One stroke that rises and splits in two, each end a person: the app's mark.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={cn('h-8 w-8 shrink-0', className)}
    >
      <g
        fill="none"
        stroke="hsl(var(--primary))"
        strokeLinecap="round"
        strokeWidth="5.5"
      >
        <path d="M24 44C24.3 36 24 29 23.6 24.5 22.6 15.2 17.4 9.2 10.2 7.6" />
        <path d="M23.6 24.5C24.8 14.8 30.4 8.8 38.4 6.9" />
      </g>
      <circle cx="9.6" cy="7.5" r="4.6" fill="hsl(var(--primary))" />
      <circle cx="38.8" cy="6.8" r="4.6" fill="hsl(var(--primary))" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 text-foreground font-display font-bold text-2xl tracking-tight',
        className,
      )}
    >
      <LogoMark />
      {APP_NAME}
    </span>
  )
}
