import { useId } from 'react'

/**
 * The OPEN-VERSE infinity mark: the brand gradient loop (red → violet → blue),
 * or a monochrome currentColor loop for small badges. Live by default — the
 * gradient is the brand's; motion comes from the caller's CSS (glow/hover).
 */
export function InfinityMark({
  className,
  mono = false
}: {
  className?: string
  mono?: boolean
}) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const d =
    'M60 32c0-11-9-20-20-20S20 21 20 32s9 20 20 20 20-9 20-20zm0 0c0 11 9 20 20 20s20-9 20-20-9-20-20-20-20 9-20 20z'

  return (
    <svg aria-hidden className={className} fill="none" viewBox="0 0 120 64">
      {!mono && (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="120" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF3B4E" />
            <stop offset="28%" stopColor="#FF8A5B" />
            <stop offset="52%" stopColor="#B06BFF" />
            <stop offset="78%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
      )}
      <path
        d={d}
        stroke={mono ? 'currentColor' : `url(#${gradientId})`}
        strokeLinecap="round"
        strokeWidth="7"
      />
    </svg>
  )
}
