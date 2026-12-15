import { useId } from 'react'
import { t } from '@/lib/strings'

/** App mark: a door on an indigo tile. Same drawing as public/favicon.svg. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  const gradient = useId()
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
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
      <rect width="40" height="40" rx="10" fill={`url(#${gradient})`} />
      <rect x="11" y="7" width="18" height="26" rx="2.5" fill="#fff" />
      <rect x="14.5" y="10.5" width="11" height="7.5" rx="1" fill="#e0e7ff" />
      <rect x="14.5" y="22" width="11" height="7.5" rx="1" fill="#e0e7ff" />
      <circle cx="25.4" cy="20" r="1.4" fill="#4338ca" />
    </svg>
  )
}

/** Mark + wordmark. `stacked` centres the name under the mark (login page). */
export function Logo({ size = 32, stacked = false }: { size?: number; stacked?: boolean }) {
  return (
    <div className={stacked ? 'flex flex-col items-center gap-2' : 'flex items-center gap-2.5'}>
      <LogoMark size={size} />
      <div className={stacked ? 'text-center leading-none' : 'leading-none'}>
        <div
          className="font-extrabold tracking-tight text-slate-900"
          style={{ fontSize: size * 0.55 }}
        >
          Kakisha
        </div>
        <div
          className="mt-0.5 font-semibold uppercase tracking-[0.28em] text-indigo-500"
          style={{ fontSize: Math.max(9, size * 0.27) }}
        >
          Core
        </div>
      </div>
    </div>
  )
}
