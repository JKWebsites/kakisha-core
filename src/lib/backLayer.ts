import { useEffect, useRef } from 'react'

/**
 * Makes the phone's back button (and the browser's) close the top dialog instead of leaving
 * the page: every open dialog adds one history entry, and going back removes the top one.
 */
interface Layer {
  back: () => void
}

const stack: Layer[] = []
let skip = 0 // history moves we made ourselves, to ignore when they report back
let bound = false
let unused = 0 // history entries whose layer closed but are not removed yet
let flushTimer: number | undefined

const onPop = () => {
  if (skip > 0) {
    skip -= 1
    return
  }
  const top = stack.pop()
  top?.back()
}

// Entries of closed layers are removed together a moment later. A layer that opens right away
// (React runs effects twice in development) takes a spare entry instead of pushing a new one.
const flush = () => {
  flushTimer = undefined
  const n = unused
  unused = 0
  if (n > 0) {
    skip += 1 // one history move, one popstate
    window.history.go(-n)
  }
}

function open(layer: Layer) {
  if (!bound) {
    window.addEventListener('popstate', onPop)
    bound = true
  }
  stack.push(layer)
  if (unused > 0) unused -= 1
  else window.history.pushState({ ...window.history.state, kakishaLayer: true }, '')
}

function close(layer: Layer) {
  const i = stack.indexOf(layer)
  if (i === -1) return // already removed by the back button
  stack.splice(i, 1)
  unused += 1
  if (flushTimer === undefined) flushTimer = window.setTimeout(flush, 0)
}

/** While `active`, the back button calls `onBack` once (then the layer is gone). */
export function useBackLayer(active: boolean, onBack: () => void) {
  const latest = useRef(onBack)
  latest.current = onBack
  useEffect(() => {
    if (!active) return
    const layer: Layer = { back: () => latest.current() }
    open(layer)
    return () => close(layer)
  }, [active])
}

/** True while a dialog is open (it owns the next back press). */
export const hasBackLayer = () => stack.length > 0
