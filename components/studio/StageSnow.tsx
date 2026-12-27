"use client"

/**
 * Snow on the stage in the winter weeks (lib/winter.ts), as on jabrod.com. It falls in the scene, a few large faint
 * flakes pass in front of the title, and it settles on the title ([data-snow="title"]) and along the top of what
 * stands below ([data-snow="ledge"]: the prompt box, the sign-in button). The cursor stirs the air and brushes it off.
 *
 * It never covers a prompt, a control or a picture: those are z-[2] or higher, and every canvas here is lower.
 * Open chats, boards, the Library and the editor have no stage, so no snow. It stops while the tab is hidden or the
 * stage is scrolled away, and with reduced motion nothing falls.
 */
import { useEffect, useRef } from "react"
import type { StudioKind } from "@/lib/kinds"
import { useReducedMotion } from "@/lib/motion"
import { buttonEdge, createBank, letterEdge } from "@/lib/snow-bank"
import { createSky } from "@/lib/snow-sky"
import { useWinter } from "@/lib/winter"

/** Room around a ledge for its snow, in pixels. */
const SIDE = 14
const ABOVE = 16
const BELOW = 40

/** A surface with snow on it. `x` and `y` are from the stage's top left; `key` changes when it needs new snow. */
interface Drift {
  el: HTMLCanvasElement
  g: CanvasRenderingContext2D
  bank: ReturnType<typeof createBank> | null
  x: number
  y: number
  w: number
  h: number
  key: string
}

export function StageSnow({ kind }: { kind?: StudioKind }) {
  return useWinter() ? <Snow kind={kind} /> : null
}

function Snow({ kind }: { kind?: StudioKind }) {
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const title = useRef<HTMLCanvasElement>(null)
  const ledge = useRef<HTMLCanvasElement>(null)
  const refit = useRef<() => void>(undefined)
  const reduce = useReducedMotion()

  useEffect(() => {
    const page = back.current?.closest<HTMLElement>("[data-stage]")?.parentElement
    if (!page || !back.current || !front.current || !title.current || !ledge.current) return
    const [behind, before] = [back.current, front.current]
    const sky = createSky(behind, before)
    const drift = (el: HTMLCanvasElement): Drift => ({ el, g: el.getContext("2d")!, bank: null, x: 0, y: 0, w: 0, h: 0, key: "" })
    const [letters, rim] = [drift(title.current), drift(ledge.current)]
    const drifts = [letters, rim]
    let frame = 0
    let last = 0
    let clock = Math.random() * 60
    let wait: ReturnType<typeof setTimeout>
    let seen = true
    let live = true

    const lands = (x: number, was: number, now: number, r: number) => drifts.some((d) => !!d.bank?.lands(x - d.x, was - d.y, now - d.y, r))
    const step = (now: number) => {
      // after a pause, such as another tab, it carries on from where it was
      const gap = last ? (now - last) / 1000 : 0
      const dt = gap > 0.1 ? 1 / 60 : gap
      last = now
      clock += dt
      // the canvases scroll with the stage, so the snow itself never needs to
      sky?.step(dt, clock, 0, lands)
      sky?.draw()
      for (const d of drifts) {
        d.bank?.step(dt, clock)
        d.bank?.draw(d.g, d.w, d.h)
      }
      frame = requestAnimationFrame(step)
    }
    const play = () => {
      cancelAnimationFrame(frame)
      last = 0
      if (!reduce && seen && !document.hidden) frame = requestAnimationFrame(step)
    }

    const size = (d: Drift, x: number, y: number, w: number, h: number, ratio: number) => {
      Object.assign(d, { x, y, w, h })
      Object.assign(d.el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
      d.el.width = Math.round(w * ratio)
      d.el.height = Math.round(h * ratio)
      d.g.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    const settle = (d: Drift, bank: Drift["bank"]) => {
      d.bank = bank
      if (reduce) bank?.fill(0.95)
      bank?.draw(d.g, d.w, d.h)
    }
    const fit = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const at = behind.getBoundingClientRect()
      if (!reduce) sky?.resize(Math.round(at.width), Math.round(at.height), ratio, 0)

      const h1 = page.querySelector<HTMLElement>('[data-snow="title"]')
      if (h1) {
        const box = h1.getBoundingClientRect()
        const em = parseFloat(getComputedStyle(h1).fontSize)
        const key = [h1.textContent, em, box.left - at.left, box.top - at.top, box.width, box.height, ratio].join()
        if (key !== letters.key) {
          letters.key = key
          // tall enough above for the snow and below for what falls off it to fade away
          const top = Math.max(0, Math.floor(box.top - at.top - em * 0.4 - 12))
          size(letters, 0, top, at.width, Math.max(1, Math.min(at.height - top, Math.ceil(box.height + em * 1.2 + 150))), ratio)
          const edge = letterEdge(h1, letters.el.getBoundingClientRect())
          settle(letters, edge && createBank(edge, 13))
        }
      }
      const block = page.querySelector<HTMLElement>('[data-snow="ledge"]')
      if (block) {
        const box = block.getBoundingClientRect()
        const [x, y] = [box.left - at.left - SIDE, box.top - at.top - ABOVE]
        const key = [box.width, ratio].join()
        // the box may move when the title changes, and keeps the snow it has
        if (key === rim.key) {
          Object.assign(rim, { x, y })
          Object.assign(rim.el.style, { left: `${x}px`, top: `${y}px` })
        } else {
          rim.key = key
          size(rim, x, y, box.width + SIDE * 2, ABOVE + BELOW, ratio)
          settle(rim, createBank(buttonEdge(box.width, box.height, parseFloat(getComputedStyle(block).borderTopLeftRadius) || 0, SIDE, ABOVE), 34))
        }
      }
    }
    /** The page and the title ease in first; the snow waits for them to stop. */
    const moving = () => document.getAnimations().some((a) => (a as CSSAnimation).animationName === "enter" && a.playState === "running")
    const later = (ms: number) => {
      clearTimeout(wait)
      if (!live) return
      wait = setTimeout(() => {
        if (moving()) return later(100)
        fit()
        watch()
        play()
      }, ms)
    }
    const resize = new ResizeObserver(() => later(150))
    const watch = () => page.querySelectorAll("[data-snow]").forEach((el) => resize.observe(el))
    resize.observe(behind)
    document.fonts?.ready.then(() => later(150))
    refit.current = () => {
      // a new title starts bare
      letters.bank = null
      letters.key = ""
      letters.g.clearRect(0, 0, letters.w, letters.h)
      later(100)
    }

    // touchmove as well, because a browser stops sending pointer moves once a finger starts to scroll
    let old: [number, number] | null = null
    const stroke = (cx: number, cy: number) => {
      const at = behind.getBoundingClientRect()
      const [x, y] = [cx - at.left, cy - at.top]
      const [px, py] = old ?? [x, y]
      if (old && !reduce) sky?.stir(x, y, x - px, y - py)
      for (const d of drifts) if (d.bank?.brush(px - d.x, py - d.y, x - d.x, y - d.y, reduce) && reduce) d.bank.draw(d.g, d.w, d.h)
      old = [x, y]
    }
    const mouse = (e: PointerEvent) => {
      if (e.pointerType !== "touch" && seen) stroke(e.clientX, e.clientY)
    }
    const touch = (e: TouchEvent) => {
      if (seen) stroke(e.touches[0].clientX, e.touches[0].clientY)
    }
    const lift = () => void (old = null)
    page.addEventListener("pointermove", mouse, { passive: true })
    page.addEventListener("pointerleave", lift)
    page.addEventListener("touchmove", touch, { passive: true })
    page.addEventListener("touchend", lift)
    page.addEventListener("touchcancel", lift)
    document.addEventListener("visibilitychange", play)
    const view = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      play()
    })
    view.observe(behind)
    page.dataset.winter = ""
    return () => {
      live = false
      cancelAnimationFrame(frame)
      clearTimeout(wait)
      resize.disconnect()
      view.disconnect()
      page.removeEventListener("pointermove", mouse)
      page.removeEventListener("pointerleave", lift)
      page.removeEventListener("touchmove", touch)
      page.removeEventListener("touchend", lift)
      page.removeEventListener("touchcancel", lift)
      document.removeEventListener("visibilitychange", play)
      delete page.dataset.winter
      refit.current = undefined
    }
  }, [reduce])

  useEffect(() => refit.current?.(), [kind])

  const air = "pointer-events-none absolute inset-0 h-full w-full"
  return (
    <>
      {/* under the stage's fade, so it thins out towards the page below */}
      <canvas ref={back} className={air} />
      <canvas ref={front} className={`${air} z-[1] mask-[linear-gradient(#000_55%,transparent_95%)]`} />
      <canvas ref={title} className="pointer-events-none absolute z-[1] h-0 w-0" />
      <canvas ref={ledge} className="pointer-events-none absolute z-[1] h-0 w-0" />
    </>
  )
}
