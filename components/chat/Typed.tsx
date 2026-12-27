"use client"

/**
 * The empty composer: things to ask for, typed out one after another, each with a drawing of what it makes. A click on the
 * drawing, or the right arrow key, puts it in the box. With reduced motion the first one stands still.
 */
import { useEffect, useRef, useState } from "react"
import { pub } from "@/lib/app-state"
import type { StudioKind } from "@/lib/kinds"
import { useReducedMotion } from "@/lib/motion"
import { SUGGESTIONS } from "./Suggestions"

const HOLD = 2600

export function Typed({ kind, current, onPick }: { kind: StudioKind; /** the one on show, for the arrow key */ current: React.RefObject<string>; onPick: (text: string) => void }) {
  const list = SUGGESTIONS[kind]
  const [at, setAt] = useState(0)
  const still = useReducedMotion()
  const line = useRef<HTMLSpanElement>(null)
  const idea = list[at % list.length]

  useEffect(() => {
    current.current = idea.text
    const el = line.current
    if (!el) return
    if (still) {
      el.textContent = idea.text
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
      el.textContent = idea.text.slice(0, Math.max(0, n))
      if (back && n <= 0) return setAt((i) => (i + 1) % list.length)
      if (!back && n >= idea.text.length) {
        back = true
        timer = window.setTimeout(step, HOLD)
        return
      }
      // a short breath after a word, a longer one after a comma
      const last = idea.text[n - 1]
      timer = window.setTimeout(step, back ? 14 : last === "," ? 210 : last === " " ? 62 : 26 + ((n * 7) % 5) * 7)
    }
    el.textContent = ""
    timer = window.setTimeout(step, 260)
    return () => clearTimeout(timer)
  }, [idea, list, still, current])

  return (
    // the words let clicks through to the box under them: only the drawing puts its idea in
    <div className="pointer-events-none absolute inset-0 flex items-start gap-3 pl-3 pr-1 pt-1.5 text-[18px] leading-7 tracking-[-0.01em] text-[var(--faint)] sm:gap-4">
      <span aria-hidden className="min-w-0 flex-1">
        <span ref={line} />
        {!still && <span className="caret" />}
      </span>
      <button
        key={at}
        type="button"
        onClick={() => onPick(idea.text)}
        aria-label={`Use: ${idea.text}`}
        title="Use this"
        className="tile fade pointer-events-auto relative h-[60px] w-[84px] shrink-0 overflow-hidden rounded-xl shadow-[inset_0_0_0_1px_var(--line)] transition-transform duration-300 hover:scale-[1.04] active:scale-[0.98] sm:h-[84px] sm:w-[129px]"
      >
        {idea.picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pub(idea.picture)} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          idea.art
        )}
      </button>
    </div>
  )
}
