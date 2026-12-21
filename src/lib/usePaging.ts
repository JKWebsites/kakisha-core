import { useEffect, useRef, useState } from 'react'
import { reducedMotion } from './motion'

/**
 * Splits a list into pages. `resetKey` (search text, filters) sends it back to page 1 when it
 * changes. `listRef` goes on the list container; a page change scrolls the list's top into view.
 */
export function usePaging<T>(items: T[], size: number, resetKey = '') {
  const [state, setState] = useState({ key: resetKey, page: 0 })
  const listRef = useRef<HTMLDivElement>(null)
  const changed = useRef(false)
  const pages = Math.max(1, Math.ceil(items.length / size))
  const page = state.key === resetKey ? Math.min(state.page, pages - 1) : 0
  const setPage = (p: number) => {
    changed.current = true
    setState({ key: resetKey, page: Math.max(0, Math.min(p, pages - 1)) })
  }
  useEffect(() => {
    if (!changed.current) return
    changed.current = false
    // glide up once the new page is laid out; the second call fixes late layout shifts (no-op when aligned)
    const behavior = reducedMotion() ? 'auto' : 'smooth'
    const go = () => listRef.current?.scrollIntoView({ block: 'start', behavior })
    const ids = [window.setTimeout(go, 30), window.setTimeout(go, 700)]
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [page])
  return { page, pages, setPage, listRef, items: items.slice(page * size, (page + 1) * size) }
}
