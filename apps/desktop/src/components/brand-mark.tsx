import { cn } from '@/lib/utils'

const assetPath = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`

// Brand badge: the OPEN-VERSE infinity mark in the app-icon squircle,
// theme-aware — light mode shows the daylight mark, dark mode the deep-space
// mark. The mark PNG carries the rounded shape and transparent corners, so no
// tile/rounding classes here. Size via className (default size-14).
export function BrandMark({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span className={cn('inline-flex size-14 shrink-0 items-center justify-center', className)} {...props}>
      <img alt="" className="size-full object-contain dark:hidden" src={assetPath('openverse-mark.png')} />
      <img alt="" className="hidden size-full object-contain dark:block" src={assetPath('openverse-mark-dark.png')} />
    </span>
  )
}
