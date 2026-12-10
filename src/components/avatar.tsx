import { cn } from '@/lib/utils'

/** A round profile photo, or the first letter of the name. */
export function Avatar({
  name,
  photo,
  className,
}: {
  name: string
  photo?: string | null
  className?: string
}) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo}
      alt=""
      className={cn('h-8 w-8 shrink-0 rounded-full object-cover', className)}
    />
  ) : (
    <span
      aria-hidden
      className={cn(
        'grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold',
        className,
      )}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
