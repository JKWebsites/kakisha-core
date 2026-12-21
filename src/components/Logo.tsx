import { useId } from 'react'
import { t } from '@/lib/strings'

const INK = '#1e1b4b'

/**
 * Wordmark: "KAKISHA" as heavy angular strokes (cut steel strip), first K in brand indigo.
 * The same drawing lives in assets/wordmark.svg - keep them in step.
 */
export function Logo({ height = 32, className }: { height?: number; className?: string }) {
  return (
    <svg
      height={height}
      viewBox="-3 -6 176 60"
      role="img"
      aria-label={t.appName}
      className={className}
    >
      <g fill="none" stroke={INK} strokeWidth="6" strokeMiterlimit="10">
        <path d="M2.5 8V44M2.5 28 20.5 9M10 20 21 46" stroke="#4f46e5" />
        <path d="M28 44 38 8 48 44M31 31H45" />
        <path d="M56.5 8V44M56.5 28 74.5 9M64 20 75 46" />
        <path d="M83.5 8V44" />
        <path d="M113 14.5H93.5V26H110.5V37.5H91" />
        <path d="M120.5 8V44M137.5 8V44M120.5 26H137.5" />
        <path d="M146 44 156 8 166 44M150 31H162" />
      </g>
    </svg>
  )
}

/** App icon: a K folded from three steel plates, with an amber weld seam, on indigo. Same as public/favicon.svg. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  const gradient = useId()
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 108 108"
      role="img"
      aria-label={t.appName}
      className={className}
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#3730a3" />
        </linearGradient>
      </defs>
      <rect width="108" height="108" rx="24" fill={`url(#${gradient})`} />
      <IconArt />
    </svg>
  )
}

/** Foreground drawing on a 108 x 108 canvas, inside the 66 px safe zone. */
function IconArt() {
  const clip = useId()
  return (
    <g transform="translate(-4 0)">
      <clipPath id={clip}>
        <rect x="36" y="32" width="46" height="44" />
      </clipPath>
      <g clipPath={`url(#${clip})`} fill="none" strokeWidth="12">
        <path d="M50 55 74 79" stroke="#a5b4fc" />
        <path d="M50 50 74 26" stroke="#c7d2fe" />
      </g>
      <rect x="36" y="32" width="12" height="44" fill="#fff" />
      <rect x="46.5" y="44" width="3" height="14" rx="1.5" fill="#fbbf24" />
    </g>
  )
}
