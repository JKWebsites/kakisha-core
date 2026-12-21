import { ChevronLeft, ChevronRight, Info } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'
import { useBackLayer } from '@/lib/backLayer'
import { t } from '@/lib/strings'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const variants: Record<Variant, string> = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700',
  secondary: 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  ghost: 'text-slate-600 hover:bg-slate-100',
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn(
        // min-h (not h): the button grows instead of overflowing when text is enlarged.
        'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...props}
    />
  )
}

const fieldBase =
  'w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-100 disabled:text-slate-500'

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => (
  <input className={cn(fieldBase, 'min-h-10', className)} {...p} />
)
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cn(fieldBase, 'min-h-10', className)} {...p} />
)
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={cn(fieldBase, 'min-h-20 py-2', className)} {...p} />
)

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      {children}
    </label>
  )
}

/** Previous / next buttons with "page / pages"; renders nothing when there is one page. */
export function Pager({
  page,
  pages,
  onChange,
}: {
  page: number
  pages: number
  onChange: (page: number) => void
}) {
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-center gap-3 py-2">
      <Button type="button" variant="secondary" disabled={page === 0} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} />
        {t.pager.prev}
      </Button>
      <span className="text-sm text-slate-600">
        {page + 1} / {pages}
      </span>
      <Button type="button" variant="secondary" disabled={page >= pages - 1} onClick={() => onChange(page + 1)}>
        {t.pager.next}
        <ChevronRight size={16} />
      </Button>
    </div>
  )
}

/** Small (i) button; tap it to read the explanation, tap elsewhere or press Esc to close. */
export function HintButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ left: 8, top: 0 })
  const box = useRef<HTMLSpanElement>(null)
  // fixed box under the button, kept inside the screen (15rem wide, 8px margin)
  const toggle = () => {
    const r = box.current?.getBoundingClientRect()
    if (r) {
      const width = Math.min(240, window.innerWidth * 0.75)
      setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: r.bottom + 4 })
    }
    setOpen((v) => !v)
  }
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const close = () => setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])
  return (
    <span ref={box} className="inline-flex align-middle">
      <button
        type="button"
        aria-label={text}
        aria-expanded={open}
        onClick={toggle}
        className="rounded-full p-1 text-slate-400 hover:text-indigo-600"
      >
        <Info size={15} />
      </button>
      {open && (
        <span
          role="note"
          style={{ left: pos.left, top: pos.top }}
          className="anim-fade fixed z-50 w-60 max-w-[75vw] rounded-lg bg-slate-800 p-3 text-xs leading-relaxed font-normal text-white shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  )
}

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200', className)}
      {...p}
    />
  )
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  useBackLayer(true, onClose)
  return (
    <div
      className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="anim-sheet max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-xl sm:rounded-2xl">
        <h2 className="mb-4 text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  )
}

/**
 * Action bar that stays pinned to the bottom of a Modal while its content scrolls,
 * so Save / Cancel are never hidden on short or zoomed-in screens.
 * On tall screens it simply sits at the end of the content.
 */
export function ModalFooter({
  className,
  pinned = true,
  ...p
}: React.HTMLAttributes<HTMLDivElement> & { pinned?: boolean }) {
  return (
    <div
      className={cn(
        pinned
          ? [
              'sticky -bottom-5 z-10 -mx-5 -mb-5 bg-white px-5 pt-2 pb-5',
              '[@media(max-height:760px)]:border-t [@media(max-height:760px)]:border-slate-200 [@media(max-height:760px)]:pt-3',
            ]
          : 'pt-2',
        className,
      )}
      {...p}
    />
  )
}

/** Number field that starts empty instead of holding a "0" to delete; empty counts as 0. */
export function NumberInput({
  value,
  onValue,
  ...p
}: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'> & {
  value: number
  onValue: (value: number) => void
}) {
  // the typed text is kept as is, so "0.5" can be typed
  const [text, setText] = useState(value ? String(value) : '')
  return (
    <Input
      type="number"
      inputMode="decimal"
      placeholder="0"
      {...p}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        onValue(Number(e.target.value))
      }}
    />
  )
}

/** Our own confirm popup (replaces the browser's window.confirm). Esc or a backdrop click cancels. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  useBackLayer(true, onCancel)
  return (
    <div
      className="anim-fade fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        className="anim-sheet w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 id="confirm-title" className="text-lg font-semibold">
          {title}
        </h2>
        <p id="confirm-message" className="mt-2 text-sm break-words text-slate-600">
          {message}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {/* Cancel is focused first so Enter can never delete by accident. */}
          <Button type="button" variant="secondary" autoFocus onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={danger ? 'danger' : 'primary'}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
