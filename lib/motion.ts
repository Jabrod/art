"use client"

/** Movement shared by the studio. The keyframes are in app/globals.css. */
import { useEffect, useState } from "react"
import { flushSync } from "react-dom"
import { useSettings } from "./settings"

/** Asked for by the computer, or in Settings. */
export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || useSettings.getState().still

/**
 * Changes the layout and moves the old one into the new one: the composer to the foot of the chat,
 * a panel in from the side. Browsers without view transitions just make the change.
 */
export function morph(change: () => void) {
  if (!("startViewTransition" in document) || still() || document.hidden) return change()
  const root = document.documentElement
  root.dataset.morph = ""
  const t = document.startViewTransition(() => flushSync(change))
  t.ready.catch(() => undefined)
  t.finished.finally(() => delete root.dataset.morph).catch(() => undefined)
}

/**
 * Keeps something on screen while it plays its way out. Returns what to show and whether it is
 * leaving, for `data-leaving`.
 */
export function usePresence<T>(value: T | null | undefined | false, ms = 140): { shown: T | null; leaving: true | undefined } {
  const [last, setLast] = useState<T | null>(value || null)
  if (value && value !== last) setLast(value)
  useEffect(() => {
    if (value || last === null) return
    const t = setTimeout(() => setLast(null), ms)
    return () => clearTimeout(t)
  }, [value, last, ms])
  return { shown: value || last, leaving: !value && last !== null ? true : undefined }
}

export function useReducedMotion() {
  const [reduce, setReduce] = useState(false)
  const own = useSettings((s) => s.still)
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setReduce(m.matches)
    on()
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  return reduce || own
}

/** How many of the letters still waiting to show this time: more when far behind, never none. */
export const letters = (waiting: number, frames = 1) => Math.min(waiting, Math.max(2, Math.ceil((waiting * frames) / 14)))

/**
 * A reply arrives in lumps; this writes it out evenly, a frame at a time. Long replies are drawn
 * less often, since each draw reads the whole reply again.
 */
export function writer(draw: (text: string) => void) {
  let text = ""
  let shown = 0
  let timer = 0
  let last = 0
  let done: (() => void) | null = null
  const stop = () => {
    cancelAnimationFrame(timer)
    timer = 0
  }
  const all = () => {
    stop()
    if (shown < text.length) draw(text)
    shown = text.length
    done?.()
  }
  const step = (now: number) => {
    timer = 0
    if (document.hidden) return all()
    const gap = shown < 3000 ? 16 : shown < 9000 ? 48 : 90
    const since = now - last
    if (since >= gap - 2) {
      last = now
      shown += letters(text.length - shown, Math.min(8, Math.max(1, since / 16.7)))
      draw(text.slice(0, shown))
    }
    if (shown < text.length) timer = requestAnimationFrame(step)
    else done?.()
  }
  return {
    add(more: string) {
      text += more
      if (document.hidden) all()
      else if (!timer) timer = requestAnimationFrame(step)
    },
    /** resolves when everything is on screen */
    end: () =>
      new Promise<void>((resolve) => {
        done = resolve
        if (shown >= text.length) resolve()
        else if (document.hidden) all()
      }),
    /** shows the rest at once */
    flush: all,
  }
}
