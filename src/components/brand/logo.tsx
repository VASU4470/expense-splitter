import { APP_NAME } from '@/lib/brand'
import { cn } from '@/lib/utils'

// A coin cut down the middle, one half filled: a neutral mark until the
// app's new name and logo are chosen.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={cn('h-8 w-8 shrink-0', className)}
    >
      <circle
        cx="24"
        cy="24"
        r="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path d="M24 4 A20 20 0 0 0 24 44 Z" fill="hsl(var(--primary))" />
      <path d="M24 4 V44" stroke="currentColor" strokeWidth="4" />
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
