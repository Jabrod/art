"use client"

/**
 * Tabs are moved by dragging them: the one that is held follows the pointer, and the others make room. A finger holds one
 * for a moment first, so the row can still be scrolled. Ctrl+Shift with an arrow moves the one that has the focus. Pulled
 * out of its row, it is the dock's to place (Dock.tsx).
 */
import { useCallback, useEffect, useRef, type RefObject } from "react"
import { flushSync } from "react-dom"
import { still } from "@/lib/motion"
import { landing, moved, shifts, type Place } from "@/lib/tabs"

const START = 5
const HOLD = 320
const EDGE = 36
const MOVE = "transform 180ms cubic-bezier(0.22, 0.8, 0.24, 1)"

/** how far out of its row a tab comes loose */
const LOOSE = 12

/** Takes a tab that left its row. */
export interface Out {
  over: (id: string, x: number, y: number) => void
  drop: (id: string) => void
  /** it went back, or was given up */
  end: () => void
}

export function useTabDrag(row: RefObject<HTMLElement | null>, ids: string[], onMove: (ids: string[]) => void, out?: Out) {
  const now = useRef({ ids, onMove, out })
  useEffect(() => {
    now.current = { ids, onMove, out }
  })
  const end = useRef<(() => void) | null>(null)
  useEffect(() => () => end.current?.(), [])
  // a tab that comes or goes meanwhile: what was measured is no longer so
  const all = ids.join("\n")
  useEffect(() => () => end.current?.(), [all])

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const box = row.current
      if (!box || e.button !== 0 || !e.isPrimary || (now.current.ids.length < 2 && !now.current.out) || (e.target as Element).closest("[data-shut]")) return
      const tab = e.currentTarget
      const { pointerId } = e
      const finger = e.pointerType === "touch"
      const startX = e.clientX
      const startY = e.clientY
      let x = startX
      let y = startY
      /** who has it while it is out of its row */
      let away: Out | undefined
      let scrolled = box.scrollLeft
      let tabs: HTMLElement[] = []
      let places: Place[] = []
      let from = -1
      let to = -1
      let frame = 0

      /** Out of its row it is somebody else's; the others close up behind it. */
      const loose = () => {
        const r = (box.closest("[data-pane]") ?? box).getBoundingClientRect()
        const is = x < r.left - LOOSE || x > r.right + LOOSE || y < r.top - LOOSE || y > r.bottom + LOOSE
        if (is && now.current.out) {
          if (!away) for (const t of tabs) t.style.transform = ""
          away = now.current.out
          tab.dataset.away = ""
          away.over(now.current.ids[from], x, y)
        } else if (away) {
          away.end()
          away = undefined
          delete tab.dataset.away
        }
        return Boolean(away)
      }
      const draw = () => {
        if (loose()) return
        const last = places.at(-1)!
        const me = places[from]
        const by = Math.max(places[0].left - me.left, Math.min(last.left + last.width - me.width - me.left, x - startX + box.scrollLeft - scrolled))
        to = landing(places, from, by)
        const room = shifts(places, from, to)
        tabs.forEach((t, i) => (t.style.transform = i === from ? `translateX(${by}px)` : room[i] ? `translateX(${room[i]}px)` : ""))
      }
      // near an end of the row it moves on by itself
      const roll = () => {
        const r = box.getBoundingClientRect()
        const by = away ? 0 : x < r.left + EDGE ? -6 : x > r.right - EDGE ? 6 : 0
        const was = box.scrollLeft
        if (by) box.scrollLeft += by
        if (box.scrollLeft !== was) draw()
        frame = requestAnimationFrame(roll)
      }
      const lift = () => {
        tabs = [...box.children] as HTMLElement[]
        places = tabs.map((t) => ({ left: t.offsetLeft, width: t.offsetWidth }))
        from = to = tabs.indexOf(tab)
        scrolled = box.scrollLeft
        tab.setPointerCapture(pointerId)
        tab.dataset.held = ""
        document.documentElement.dataset.dragging = ""
        if (!still()) tabs.forEach((t, i) => i !== from && (t.style.transition = MOVE))
        frame = requestAnimationFrame(roll)
      }
      const clear = () => {
        cancelAnimationFrame(frame)
        clearTimeout(timer)
        window.removeEventListener("pointermove", move)
        window.removeEventListener("pointerup", up)
        window.removeEventListener("pointercancel", gone)
        tab.removeEventListener("touchmove", pan)
        document.removeEventListener("keydown", esc, true)
        delete document.documentElement.dataset.dragging
        end.current = null
      }
      const level = () => {
        for (const t of tabs) t.style.transition = t.style.transform = ""
        delete tab.dataset.held
        delete tab.dataset.away
      }
      const stop = () => {
        clear()
        away?.end()
        level()
      }
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return
        // let go where nothing told us, such as over a page
        if (!ev.buttons) return stop()
        x = ev.clientX
        y = ev.clientY
        if (from < 0) {
          const far = Math.hypot(x - startX, y - startY) > START
          // a finger that moves before the hold is over scrolls the row
          if (finger) return far ? stop() : undefined
          if (!far) return
          lift()
        }
        draw()
      }
      const gone = (ev: PointerEvent) => ev.pointerId === pointerId && stop()
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return
        clear()
        if (from < 0) return
        // the press that ends here isn't one on the tab
        const quiet = (c: MouseEvent) => (c.stopPropagation(), c.preventDefault())
        tab.addEventListener("click", quiet, { capture: true, once: true })
        setTimeout(() => tab.removeEventListener("click", quiet, true))
        if (away) {
          level()
          return flushSync(() => away!.drop(now.current.ids[from]))
        }
        const home = shifts(places, from, to)[from]
        const settle = () => {
          end.current = null
          clearTimeout(done)
          level()
          if (to !== from) flushSync(() => now.current.onMove(moved(now.current.ids, from, to)))
        }
        const done = setTimeout(settle, still() ? 0 : 180)
        end.current = () => {
          clearTimeout(done)
          end.current = null
          level()
        }
        if (!still()) tab.style.transition = MOVE
        tab.style.transform = `translateX(${home}px)`
      }
      const pan = (ev: TouchEvent) => from >= 0 && ev.preventDefault()
      const esc = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape" || from < 0) return
        ev.stopPropagation()
        stop()
      }
      end.current?.()
      const timer = finger ? setTimeout(() => (lift(), draw()), HOLD) : undefined
      // on the window: a quick hand has left the tab before the drag has begun
      window.addEventListener("pointermove", move)
      window.addEventListener("pointerup", up)
      window.addEventListener("pointercancel", gone)
      tab.addEventListener("touchmove", pan, { passive: false })
      document.addEventListener("keydown", esc, true)
      end.current = stop
    },
    [row],
  )

  /** Moves the tab with this id one place. */
  const nudge = (id: string, by: 1 | -1) => {
    const from = ids.indexOf(id)
    const to = from + by
    if (from >= 0 && to >= 0 && to < ids.length) onMove(moved(ids, from, to))
  }
  return { onPointerDown, nudge }
}
