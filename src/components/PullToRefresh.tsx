import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

const TRIGGER = 70 // indicator travel (px) that starts a refresh
const HOLD_MS = 400 // a longer still press is a kanban card drag, not a pull

/** Touch only: pull down at the top of the page to reload the data. */
export function PullToRefresh() {
  const qc = useQueryClient()
  const [pull, setPull] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let start: { x: number; y: number; at: number } | null = null
    let distance = 0
    let pulling = false
    let running = false

    const reset = () => {
      start = null
      pulling = false
      distance = 0
      setPull(0)
    }
    const down = (e: TouchEvent) => {
      reset()
      // dialogs are fixed overlays with their own scrolling
      const inDialog = (e.target as Element).closest?.('.fixed')
      if (running || inDialog || e.touches.length !== 1 || window.scrollY > 0) return
      const { clientX: x, clientY: y } = e.touches[0]
      start = { x, y, at: Date.now() }
    }
    const move = (e: TouchEvent) => {
      if (!start) return
      const dx = e.touches[0].clientX - start.x
      const dy = e.touches[0].clientY - start.y
      if (!pulling) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
        // sideways, upward or after a hold: leave the gesture alone
        if (dy <= Math.abs(dx) || Date.now() - start.at > HOLD_MS) return reset()
        pulling = true
      }
      distance = Math.max(0, Math.min(TRIGGER * 1.4, dy / 2))
      setPull(distance)
    }
    const up = async () => {
      const go = distance >= TRIGGER
      reset()
      if (!go) return
      running = true
      setBusy(true)
      const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
      // visible for a moment even on a fast network, and never stuck when offline
      await Promise.all([Promise.race([qc.invalidateQueries(), wait(10_000)]), wait(600)])
      running = false
      setBusy(false)
    }

    window.addEventListener('touchstart', down, { passive: true })
    window.addEventListener('touchmove', move, { passive: true })
    window.addEventListener('touchend', up)
    window.addEventListener('touchcancel', reset)
    return () => {
      window.removeEventListener('touchstart', down)
      window.removeEventListener('touchmove', move)
      window.removeEventListener('touchend', up)
      window.removeEventListener('touchcancel', reset)
    }
  }, [qc])

  const offset = busy ? TRIGGER : pull
  if (!offset) return null
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 z-[44] flex justify-center"
      style={{ top: `calc(env(safe-area-inset-top) + ${offset - 40}px)` }}
    >
      <div className="rounded-full border border-slate-200 bg-white p-2.5 shadow-lg">
        <RefreshCw
          size={20}
          className={cn(busy && 'animate-spin', offset >= TRIGGER ? 'text-indigo-600' : 'text-slate-400')}
          style={busy ? undefined : { transform: `rotate(${pull * 4}deg)` }}
        />
      </div>
    </div>
  )
}
