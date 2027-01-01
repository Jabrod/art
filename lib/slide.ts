"use client"

/** Sliding from one file to the next: a mouse or a finger drags it, a wheel or two fingers push it, the arrow keys step. */
import { useCallback, useEffect, useLayoutEffect, useRef } from "react"
import { still } from "./motion"

/** Left of this one, or right of it. */
export type Way = -1 | 1
export const GAP = 128
const MS = 300

/** How far it moves with the hand: freely towards a file, and hardly where there is none. */
export const pulled = (x: number, before: boolean, next: boolean) => ((x > 0 && !before) || (x < 0 && !next) ? Math.sign(x) * Math.min(90, Math.abs(x) * 0.28) : x)

/** Where it goes when it is let go: a fifth of the way, or a flick, is enough. `v` is in px per ms. */
export function settle(x: number, v: number, width: number, before: boolean, next: boolean): Way | 0 {
  const flick = Math.abs(v) > 0.45 && Math.abs(x) > 12
  // a flick back the other way means no
  if (flick && Math.sign(v) !== Math.sign(x)) return 0
  if (!flick && Math.abs(x) < width * 0.2) return 0
  return x > 0 ? (before ? -1 : 0) : next ? 1 : 0
}

/**
 * Turns a wheel's turns into steps. A notch of a mouse wheel is a step. Two fingers on a trackpad send dozens of small turns,
 * and the page goes on getting them, weaker and weaker, after they have left it: those are one step.
 */
export class Wheel {
  private sum = 0
  private size = 0
  private last = -Infinity
  private stepped = -Infinity
  private spent = false
  turn(dx: number, dy: number, at: number, mode = 0): Way | 0 {
    const d = (Math.abs(dx) > Math.abs(dy) ? dx : dy) * (mode ? 40 : 1)
    if (!d) return 0
    const quiet = at - this.last > 160
    // still turning as hard as before, and for long enough: that is a wheel being spun
    const spun = at - this.stepped > 380 && Math.abs(d) >= 40 && Math.abs(d) >= this.size
    this.last = at
    this.size = Math.abs(d)
    if (quiet || spun) {
      this.sum = 0
      this.spent = false
    }
    if (this.spent) return 0
    if (Math.sign(d) !== Math.sign(this.sum)) this.sum = 0
    this.sum += d
    if (Math.abs(this.sum) < 48) return 0
    this.sum = 0
    this.spent = true
    this.stepped = at
    return d > 0 ? 1 : -1
  }
}

interface Slide {
  /** the area that is dragged */
  area: HTMLElement | null
  before: boolean
  next: boolean
  /** a tool is open, or there is nothing to slide to */
  off: boolean
  onGo: (way: Way) => void
  /** stays the same from file to file, so a long push of the fingers is still one step */
  wheel: React.RefObject<Wheel>
  /** a step asked for before the last one was done; the next file takes it */
  more: React.RefObject<Way | 0>
}

/** Gives the ref of what slides, and a step for buttons and keys. */
export function useSlide({ area, before, next, off, onGo, wheel, more }: Slide) {
  const track = useRef<HTMLDivElement>(null)
  const now = useRef({ before, next, off, onGo })
  now.current = { before, next, off, onGo }
  const going = useRef<{ way: Way; timer: ReturnType<typeof setTimeout> } | null>(null)

  const put = (x: number, ms = 0) => {
    const t = track.current
    if (!t) return
    t.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.22, 0.8, 0.24, 1)` : "none"
    t.style.transform = x ? `translate3d(${x}px, 0, 0)` : ""
  }
  const arrive = useCallback(() => {
    const g = going.current
    if (!g) return
    clearTimeout(g.timer)
    going.current = null
    now.current.onGo(g.way)
  }, [])

  const go = useCallback(
    (way: Way, ms = MS) => {
      const n = now.current
      if (n.off) return
      // pressed again before it got there: it is there now, and goes on
      if (going.current) {
        more.current = way
        return arrive()
      }
      if (way < 0 ? !n.before : !n.next) return
      if (still() || !track.current) return n.onGo(way)
      put(-way * (track.current.clientWidth + GAP), ms)
      going.current = { way, timer: setTimeout(arrive, ms) }
    },
    [arrive, more],
  )
  useEffect(() => {
    const way = more.current
    more.current = 0
    if (way) go(way, 200)
  }, [go, more])

  // a step is finished if this goes away in the middle of it
  useEffect(() => () => clearTimeout(going.current?.timer), [])
  useLayoutEffect(() => {
    if (off) put(0)
  }, [off])

  useEffect(() => {
    if (!area) return
    let from: { id: number; x: number; y: number; held: boolean; trail: { x: number; t: number }[] } | null = null
    const width = () => (track.current?.clientWidth ?? area.clientWidth) + GAP

    const down = (e: PointerEvent) => {
      if (from && e.pointerId !== from.id) return cancel() // a second finger: that's a pinch
      if (now.current.off || e.button || (!now.current.before && !now.current.next) || (window.visualViewport?.scale ?? 1) > 1.05) return
      if ((e.target as Element).closest("input, textarea, [data-still]")) return
      if (going.current) arrive()
      from = { id: e.pointerId, x: e.clientX, y: e.clientY, held: false, trail: [] }
    }
    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return
      const dx = e.clientX - from.x
      if (!from.held) {
        if (Math.abs(dx) < 7) return
        if (Math.abs(e.clientY - from.y) > Math.abs(dx)) return void (from = null)
        from.held = true
        area.setPointerCapture(e.pointerId)
        area.dataset.held = ""
      }
      from.trail.push({ x: e.clientX, t: e.timeStamp })
      if (from.trail.length > 6) from.trail.shift()
      put(pulled(dx, now.current.before, now.current.next))
    }
    const up = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return
      const { held, x, trail } = from
      if (!held) return void (from = null)
      const dx = e.clientX - x
      const old = trail.find((p) => e.timeStamp - p.t < 90)
      const v = old && e.timeStamp > old.t ? (e.clientX - old.x) / (e.timeStamp - old.t) : 0
      const way = settle(dx, v, width(), now.current.before, now.current.next)
      // what is left of the way, at about the hand's own speed
      if (way) {
        over()
        go(way, still() ? 0 : Math.round(Math.min(MS, Math.max(140, (width() - Math.abs(dx)) / Math.max(1.6, Math.abs(v))))))
      } else cancel()
      // the press that ended the drag isn't a click on what's under it
      const click = (c: Event) => (c.stopPropagation(), c.preventDefault())
      area.addEventListener("click", click, { capture: true, once: true })
      setTimeout(() => area.removeEventListener("click", click, true), 60)
    }
    const over = () => {
      from = null
      delete area.dataset.held
    }
    const cancel = () => {
      if (from?.held) put(0, still() ? 0 : 220)
      over()
    }
    const turn = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || now.current.off || (e.target as Element).closest("input, textarea")) return
      // a sideways push would otherwise go back a page
      e.preventDefault()
      const way = wheel.current.turn(e.deltaX, e.deltaY, e.timeStamp, e.deltaMode)
      if (way) go(way)
    }
    area.addEventListener("pointerdown", down)
    area.addEventListener("pointermove", move)
    area.addEventListener("pointerup", up)
    area.addEventListener("pointercancel", cancel)
    area.addEventListener("wheel", turn, { passive: false })
    return () => {
      area.removeEventListener("pointerdown", down)
      area.removeEventListener("pointermove", move)
      area.removeEventListener("pointerup", up)
      area.removeEventListener("pointercancel", cancel)
      area.removeEventListener("wheel", turn)
    }
  }, [area, arrive, go, wheel])

  return { track, go }
}
