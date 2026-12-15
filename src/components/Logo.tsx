import { useId } from 'react'
import { t } from '@/lib/strings'

const INK = '#1e1b4b'

/**
 * Wordmark: "KAKISHA" drawn as heavy, angular strokes (like cut metal strip),
 * with a little welder's helmet standing in for the dot of the "I" and
 * sparks flying off towards the "S".
 * The same drawing lives in assets/wordmark.svg - keep them in step.
 */
export function Logo({ height = 32, className }: { height?: number; className?: string }) {
  const clip = useId()
  // viewBox is 176 x 59
  return (
    <svg
      height={height}
      viewBox="-3 -15 176 59"
      role="img"
      aria-label={t.appName}
      className={className}
    >
      <defs>
        <clipPath id={clip}>
          <rect x="-3" y="12" width="176" height="28" />
        </clipPath>
      </defs>

      {/* letters */}
      <g
        clipPath={`url(#${clip})`}
        fill="none"
        stroke={INK}
        strokeWidth="5"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      >
        {/* K */}
        <path d="M2.5 8V44M2.5 28 20.5 9M10 20 21 46" />
        {/* A */}
        <path d="M28 44 38 8 48 44M31 31H45" />
        {/* K */}
        <path d="M56.5 8V44M56.5 28 74.5 9M64 20 75 46" />
        {/* I */}
        <path d="M83.5 8V44" />
        {/* S */}
        <path d="M113 14.5H93.5V26H110.5V37.5H91" />
        {/* H */}
        <path d="M120.5 8V44M137.5 8V44M120.5 26H137.5" />
        {/* A */}
        <path d="M146 44 156 8 166 44M150 31H162" />
      </g>

      {/* welder's helmet on the I, with sparks */}
      <g transform="translate(83.5 11) scale(1.3) translate(-83.5 -11)">
      <path d="M74.5 9V4.5C74.5-2 78.5-6 83.5-6S92.5-2 92.5 4.5V9Z" fill="#4f46e5" />
      <rect x="72.5" y="7.5" width="22" height="3.5" rx="1.75" fill="#3730a3" />
      <rect x="77.5" y="-1.5" width="12" height="6.5" rx="1.6" fill="#0f172a" />
      <path d="M79.5 3.2 83 0" stroke="#fbbf24" strokeWidth="1.3" strokeLinecap="round" />

      {/* sparks */}
      <g stroke="#f59e0b" strokeWidth="1.6" strokeLinecap="round">
        <path d="M99 2.5V-2.5M99 2.5 103.5 0M99 2.5 102.5 6M99 2.5 94.7 5M104 -4 108 -7" />
      </g>
      <circle cx="99" cy="2.5" r="1.7" fill="#fde68a" />
      <circle cx="108.5" cy="1" r="1.1" fill="#f59e0b" />
      <circle cx="112" cy="-5" r="0.9" fill="#fbbf24" />
      <circle cx="105" cy="8" r="0.8" fill="#fbbf24" />
      </g>
    </svg>
  )
}

/** App icon: white K with a welder's helmet and sparks on indigo. Same as public/favicon.svg. */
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
  return (
    <g transform="translate(-3 8)">
      {/* K */}
      <g transform="translate(40 36.6) scale(1.25)" fill="none" stroke="#fff" strokeWidth="5.4" strokeMiterlimit="10">
        <path d="M2.5 0V28M2.5 16.5 20.5 0M10 8.5 21 28" />
      </g>
      {/* helmet on the K's stem */}
      <path d="M32 33.5V28C32 19.5 37 15 43.5 15S55 19.5 55 28V33.5Z" fill="#e0e7ff" />
      <rect x="29.5" y="31" width="28" height="5" rx="2.5" fill="#a5b4fc" />
      <rect x="36" y="21" width="15" height="8.5" rx="2" fill="#1e1b4b" />
      <path d="M38.5 27 43 23" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
      {/* sparks */}
      <g stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round">
        <path d="M72 41V34M72 41 78.5 37.5M72 41 77.5 46M72 41 66 45M79 32 83 29" />
      </g>
      <circle cx="72" cy="41" r="2.4" fill="#fef3c7" />
      <circle cx="84" cy="40" r="1.5" fill="#fbbf24" />
      <circle cx="82" cy="49.5" r="1.2" fill="#fcd34d" />
    </g>
  )
}
