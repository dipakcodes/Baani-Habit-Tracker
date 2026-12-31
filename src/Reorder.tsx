import { KeyboardEvent, PointerEvent, ReactNode, useEffect, useRef } from 'react'

const HOLD = 350 // ms before a touch picks a row up, so taps and scrolling still work
const EDGE = 110 // px from the top or bottom where the page starts to scroll

/** A list whose rows (elements with data-id) are moved by holding and dragging, or with Alt and the arrow keys. */
export function Reorder({ children, onMove }: { children: ReactNode; onMove: (id: string, to: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const skipClick = useRef(false)
  const stop = useRef<() => void>(undefined)
  const rows = () => [...box.current!.querySelectorAll<HTMLElement>(':scope > [data-id]')]

  useEffect(() => {
    const el = box.current!
    // Must be a non-passive listener, or the page scrolls under the finger during a drag.
    const hold = (e: TouchEvent) => { if (dragging.current) e.preventDefault() }
    el.addEventListener('touchmove', hold, { passive: false })
    return () => { el.removeEventListener('touchmove', hold); stop.current?.() }
  }, [])

  const down = (e: PointerEvent) => {
    const row = (e.target as Element).closest<HTMLElement>('[data-id]')
    if (!row || !e.isPrimary || e.button) return
    stop.current?.()
    skipClick.current = false
    const mouse = e.pointerType === 'mouse', startX = e.clientX, startY = e.clientY
    let y = startY, scroll = 0, frame = 0, from = 0, to = 0
    let list: HTMLElement[] = [], tops: number[] = [], heights: number[] = [], gap = 0

    const place = () => {
      const dy = y - startY + window.scrollY - scroll
      row.style.translate = `0 ${dy}px`
      const top = tops[from] + dy, bottom = top + heights[from]
      // A row gives way once the dragged one covers its middle.
      to = from
      for (let i = from + 1; i < list.length; i++) if (bottom > tops[i] + heights[i] / 2) to = i
      for (let i = from - 1; i >= 0; i--) if (top < tops[i] + heights[i] / 2) to = i
      const step = heights[from] + gap
      list.forEach((r, i) => { if (i !== from) r.style.translate = i > from && i <= to ? `0 ${-step}px` : i < from && i >= to ? `0 ${step}px` : '' })
      return dy
    }
    const tick = () => {
      const near = y < EDGE ? y - EDGE : y > innerHeight - EDGE ? y - innerHeight + EDGE : 0
      if (near) { window.scrollBy(0, near / 9); place() }
      frame = requestAnimationFrame(tick)
    }
    const lift = () => {
      list = rows(); from = to = list.indexOf(row)
      if (from < 0 || list.length < 2) return end()
      const rects = list.map(r => r.getBoundingClientRect())
      tops = rects.map(r => r.top); heights = rects.map(r => r.height); gap = tops[1] - tops[0] - heights[0]
      scroll = window.scrollY
      dragging.current = skipClick.current = true
      box.current!.dataset.dragging = ''
      row.dataset.lifted = ''
      navigator.vibrate?.(12)
      frame = requestAnimationFrame(tick)
    }
    const timer = setTimeout(lift, HOLD)
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      y = ev.clientY
      if (dragging.current) place()
      else if (Math.hypot(ev.clientX - startX, y - startY) > 8) {
        if (!mouse) return end() // the finger is scrolling
        clearTimeout(timer); lift(); if (dragging.current) place()
      }
    }
    const drop = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      if (!dragging.current) return end()
      // On a slow phone the hold timer can fire late, during what was really a quick tap.
      if (ev.timeStamp - e.timeStamp < HOLD && Math.hypot(ev.clientX - startX, ev.clientY - startY) <= 8) { skipClick.current = false; return end() }
      const dy = place(), target = to
      const slot = target > from ? tops[target] + heights[target] - heights[from] - tops[from] : tops[target] - tops[from]
      const id = row.dataset.id!, moved = target !== from
      end()
      if (moved) onMove(id, target)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) row.animate([{ translate: `0 ${dy - slot}px` }, { translate: '0 0' }], { duration: 170, easing: 'ease-out' })
    }
    const cancel = (ev: globalThis.PointerEvent) => { if (ev.pointerId === e.pointerId) end() }
    const escape = (ev: globalThis.KeyboardEvent) => { if (ev.key === 'Escape') end() }
    const end = () => {
      clearTimeout(timer); cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', escape)
      dragging.current = false
      list.forEach(r => { r.style.translate = '' })
      delete row.dataset.lifted
      if (box.current) delete box.current.dataset.dragging
      stop.current = undefined
    }
    stop.current = end
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', escape)
  }
  const key = (e: KeyboardEvent) => {
    skipClick.current = false
    const row = (e.target as Element).closest<HTMLElement>('[data-id]')
    if (!row || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    const list = rows(), to = list.indexOf(row) + (e.key === 'ArrowUp' ? -1 : 1)
    if (to < 0 || to >= list.length) return
    onMove(row.dataset.id!, to)
    requestAnimationFrame(() => row.focus())
  }
  return (
    <div ref={box} className="rows reorder" onPointerDown={down} onKeyDown={key} onContextMenu={e => { if (stop.current) e.preventDefault() }}
      onClickCapture={e => { if (skipClick.current) { skipClick.current = false; e.preventDefault(); e.stopPropagation() } }}>{children}</div>
  )
}
