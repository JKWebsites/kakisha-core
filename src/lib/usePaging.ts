import { useEffect, useRef, useState } from 'react'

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
    // a moment later, once the new page is laid out
    const id = window.setTimeout(() => listRef.current?.scrollIntoView({ block: 'start' }), 30)
    return () => window.clearTimeout(id)
  }, [page])
  return { page, pages, setPage, listRef, items: items.slice(page * size, (page + 1) * size) }
}
