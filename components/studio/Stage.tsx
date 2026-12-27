"use client"

/**
 * The stage behind the home and sign-in screens: a prompt types itself out, then the picture that
 * prompt really made develops behind the page and drifts, then the next. The images are the
 * studio's own models' output (lib/artwork.ts). With reduced motion one picture and its prompt
 * stay still. It rests while the tab is hidden.
 */
import { useEffect, useState } from "react"
import { Image as ImageIcon } from "lucide-react"
import { pub } from "@/lib/app-state"
import { ARTWORK } from "@/lib/artwork"

const HOLD = 8000
const LETTER = 34

export function useReducedMotion() {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setReduce(m.matches)
    on()
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  return reduce
}

export function Stage({ onUse, className = "" }: { onUse?: (prompt: string) => void; className?: string }) {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  const [typed, setTyped] = useState(0)
  const [shown, setShown] = useState(0)
  const [before, setBefore] = useState<number | null>(null)
  const art = ARTWORK[i]
  const done = reduce || typed >= art.prompt.length

  useEffect(() => {
    if (reduce) return
    const t = setTimeout(
      () => {
        if (document.visibilityState !== "visible") return setTyped((n) => (n >= art.prompt.length ? n : n + 1))
        if (typed < art.prompt.length) {
          setTyped(typed + 1)
          if (typed + 1 === art.prompt.length && shown !== i) {
            setBefore(shown)
            setShown(i)
          }
        } else {
          setI((i + 1) % ARTWORK.length)
          setTyped(0)
        }
      },
      typed < art.prompt.length ? LETTER : HOLD,
    )
    return () => clearTimeout(t)
  }, [typed, i, reduce, art.prompt.length, shown])

  return (
    <div className={`absolute inset-x-0 top-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0" aria-hidden>
        {before !== null && before !== shown && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pub(ARTWORK[before].src)} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div key={shown} className="develop absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pub(ARTWORK[shown].src)} alt="" className="drift h-full w-full object-cover" />
        </div>
        {/* the page's own colour rises over the lower part, so type sits on a dark ground */}
        <div className="absolute inset-0 bg-paper/25" />
        <div className="absolute inset-x-0 -bottom-px h-3/4 bg-linear-to-t from-paper from-3% via-paper/85 via-45% to-transparent" />
      </div>
      <button
        type="button"
        data-kind="image"
        disabled={!onUse}
        onClick={() => onUse?.(art.prompt)}
        aria-label={onUse ? `Use this prompt: ${art.prompt}` : undefined}
        aria-hidden={onUse ? undefined : true}
        className="on-kind absolute right-4 top-4 flex max-w-[min(440px,calc(100%-2rem))] items-center gap-2 rounded-3xl rounded-tr-lg bg-(--kind) px-4 py-2 text-left text-[13px] font-medium leading-5 text-on enabled:hover:brightness-110 sm:right-6 sm:top-6"
      >
        <ImageIcon className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0">
          {reduce ? art.prompt : art.prompt.slice(0, typed)}
          {!done && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] bg-on" />}
        </span>
        {done && <span className="shrink-0 font-semibold">{art.model}</span>}
      </button>
    </div>
  )
}
