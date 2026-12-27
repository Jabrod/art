"use client"

/**
 * The stage behind the home and sign-in screens: a prompt types itself out, then the picture that
 * prompt really made comes up behind the page and drifts, then the next. The images are the
 * studio's own models' output (lib/artwork.ts). With reduced motion one picture and its prompt
 * stay still. It rests while the tab is hidden.
 *
 * Letters go straight to the page, not through React, and the caption already has its full size,
 * so nothing is laid out again while it types.
 */
import { memo, useEffect, useRef, useState } from "react"
import { Image as ImageIcon } from "lucide-react"
import { pub } from "@/lib/app-state"
import { ARTWORK } from "@/lib/artwork"
import { useReducedMotion } from "@/lib/motion"

const HOLD = 9000
const LETTER = 38

export const Stage = memo(function Stage({ onUse, className = "" }: { onUse?: (prompt: string) => void; className?: string }) {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  /** the pictures on screen: the one going and the one coming */
  const [up, setUp] = useState([0])
  const words = useRef<HTMLSpanElement>(null)
  const art = ARTWORK[i]

  useEffect(() => {
    const el = words.current
    if (!el) return
    if (reduce) {
      el.textContent = art.prompt
      return
    }
    let at = 0
    let timer: ReturnType<typeof setTimeout>
    const next = new Image()
    const picture = i === 0 ? Promise.resolve() : ((next.src = pub(art.src)), next.decode().catch(() => undefined))
    let live = true
    el.textContent = ""
    const tick = () => {
      if (document.hidden) {
        timer = setTimeout(tick, 1000)
      } else if (at < art.prompt.length) {
        el.textContent = art.prompt.slice(0, ++at)
        timer = setTimeout(tick, LETTER)
      } else {
        picture.then(() => {
          if (!live) return
          setUp((cur) => (cur.at(-1) === i ? cur : [cur.at(-1)!, i]))
          timer = setTimeout(() => setI((i + 1) % ARTWORK.length), HOLD)
        })
      }
    }
    timer = setTimeout(tick, i === 0 ? 700 : LETTER)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [i, reduce, art])

  return (
    <div className={`absolute inset-x-0 top-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0" aria-hidden>
        {/* ends short of the edge, under solid ground, so no line of it shows there */}
        <div className="absolute inset-x-0 top-0 bottom-2 overflow-hidden">
          {up.map((n) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={n} src={pub(ARTWORK[n].src)} alt="" className="stage-image absolute inset-0 h-full w-full object-cover" />
          ))}
        </div>
        {/* the page rises over the lower part, so type sits on a dark ground */}
        <div className="absolute inset-0 bg-paper/15" />
        <div className="absolute inset-x-0 -bottom-px h-3/4 bg-linear-to-t from-paper from-3% via-paper/80 via-45% to-transparent" />
      </div>
      <button
        type="button"
        disabled={!onUse}
        onClick={() => onUse?.(art.prompt)}
        aria-label={onUse ? `Use this prompt: ${art.prompt}` : undefined}
        aria-hidden={onUse ? undefined : true}
        className="absolute right-4 top-4 flex max-w-[min(420px,calc(100%-2rem))] items-start gap-2.5 rounded-2xl bg-black/70 px-4 py-2.5 text-left text-[13px] leading-5 text-white transition-colors enabled:hover:bg-black/90 sm:right-6 sm:top-6"
      >
        <ImageIcon className="mt-0.5 size-4 shrink-0 text-act" aria-hidden />
        <span className="grid min-w-0">
          <span className="invisible [grid-area:1/1]">{art.prompt}</span>
          <span ref={words} className="[grid-area:1/1]" />
          <span className="text-white/75">{art.model}</span>
        </span>
      </button>
    </div>
  )
})
