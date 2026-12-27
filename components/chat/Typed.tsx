"use client"

/**
 * The empty composer: things to ask for, typed out one after another. The right arrow key puts the one on show in the box. With reduced motion the first one stands still.
 */
import { useEffect, useRef, useState } from "react"
import type { StudioKind } from "@/lib/kinds"
import { useReducedMotion } from "@/lib/motion"
import { SUGGESTIONS } from "./Suggestions"

const HOLD = 2600

export function Typed({ kind, current }: { kind: StudioKind; /** the one on show, for the arrow key */ current: React.RefObject<string> }) {
  const list = SUGGESTIONS[kind]
  const [at, setAt] = useState(0)
  const still = useReducedMotion()
  const line = useRef<HTMLSpanElement>(null)
  const idea = list[at % list.length]

  useEffect(() => {
    current.current = idea
    const el = line.current
    if (!el) return
    if (still) {
      el.textContent = idea
      return
    }
    // letters go straight to the page: nothing renders while it types
    let n = 0
    let back = false
    let timer = 0
    const step = () => {
      if (document.hidden) {
        timer = window.setTimeout(step, 400)
        return
      }
      n += back ? -3 : 1
      el.textContent = idea.slice(0, Math.max(0, n))
      if (back && n <= 0) return setAt((i) => (i + 1) % list.length)
      if (!back && n >= idea.length) {
        back = true
        timer = window.setTimeout(step, HOLD)
        return
      }
      // a short breath after a word, a longer one after a comma
      const last = idea[n - 1]
      timer = window.setTimeout(step, back ? 14 : last === "," ? 210 : last === " " ? 62 : 26 + ((n * 7) % 5) * 7)
    }
    el.textContent = ""
    timer = window.setTimeout(step, 260)
    return () => clearTimeout(timer)
  }, [idea, list, still, current])

  return (
    // clicks go through to the box under it
    <span aria-hidden className="pointer-events-none absolute inset-0 pl-3 pr-1 pt-1.5 text-[18px] leading-7 tracking-[-0.01em] text-[var(--faint)]">
      <span ref={line} />
      {!still && <span className="caret" />}
    </span>
  )
}
