"use client"

/** Things to make, as a row of cards with the middle one in front. Pressing a card uses its prompt. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, Play } from "lucide-react"
import { pub } from "@/lib/app-state"
import { filmOf, inTab, pictureOf, TABS, type Design, type DesignTab } from "@/lib/designs"
import { useReducedMotion } from "@/lib/motion"

interface Props {
  /** only this tab, with no others to choose */
  only?: DesignTab
  picked?: string
  onPick: (d: Design) => void
  /** the card in front, as it changes */
  onFront?: (picture: string) => void
}

export function Designs({ only, picked, onPick, onFront }: Props) {
  const [tab, setTab] = useState<DesignTab>(only ?? "Featured")
  const cards = inTab(tab)
  const row = useRef<HTMLDivElement>(null)
  const [front, setFront] = useState(Math.floor((cards.length - 1) / 2))
  const still = useReducedMotion()
  const tell = useRef(onFront)
  tell.current = onFront

  /** Sizes each card by how far it is from the middle. */
  const place = useCallback(() => {
    const el = row.current
    if (!el) return
    const mid = el.scrollLeft + el.clientWidth / 2
    let best = 0
    let least = Infinity
    ;[...el.children].forEach((c, i) => {
      const card = c as HTMLElement
      const off = (card.offsetLeft + card.offsetWidth / 2 - mid) / card.offsetWidth
      card.style.setProperty("--off", String(Math.max(-1, Math.min(1, off))))
      card.style.setProperty("--far", String(Math.min(1, Math.abs(off))))
      if (Math.abs(off) < least) [least, best] = [Math.abs(off), i]
    })
    setFront(best)
  }, [])

  const go = useCallback(
    (i: number, behavior: ScrollBehavior = still ? "instant" : "smooth") => {
      const el = row.current
      const card = el?.children[i] as HTMLElement | undefined
      if (el && card) el.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - el.clientWidth / 2, behavior })
    },
    [still],
  )

  useLayoutEffect(() => {
    go(Math.floor((inTab(tab).length - 1) / 2), "instant")
    place()
  }, [tab, go, place])
  useEffect(() => {
    const el = row.current
    if (!el) return
    let frame = 0
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(place)
    }
    el.addEventListener("scroll", later, { passive: true })
    const size = new ResizeObserver(later)
    size.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener("scroll", later)
      size.disconnect()
    }
    // each tab has a row of its own
  }, [place, tab])

  const shown = cards[Math.min(front, cards.length - 1)]
  const picture = pictureOf(shown)
  useEffect(() => tell.current?.(picture), [picture])

  return (
    <section aria-label="Ideas" className="relative">
      {!only && <div role="tablist" aria-label="Ideas" className="flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:justify-center">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={t === tab}
            onClick={() => setTab(t)}
            className={`h-10 shrink-0 rounded-full px-3.5 text-[14.5px] transition-colors sm:px-4 ${t === tab ? "bg-white/15 text-white" : "text-white/65 hover:text-white"}`}
          >
            {t}
          </button>
        ))}
      </div>}
      <div className="group/row relative mt-3">
        <div
          ref={row}
          key={tab}
          className="fade flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain py-3 [--card:min(58vw,280px)] [scrollbar-width:none]"
          style={{ paddingInline: "calc(50% - var(--card) / 2)" }}
          onKeyDown={(e) => {
            const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
            const to = Math.max(0, Math.min(cards.length - 1, front + by))
            if (!by) return
            e.preventDefault()
            go(to)
            row.current?.children[to]?.querySelector("button")?.focus({ preventScroll: true })
          }}
        >
          {cards.map((d, i) => (
            <div key={d.id} className="shrink-0 snap-center px-1.5 [--far:1] [--off:0]" style={{ width: "var(--card)" }}>
              <button
                type="button"
                aria-label={`${d.name}: ${d.subject}`}
                aria-pressed={picked === d.id}
                onClick={() => (go(i), onPick(d))}
                className={`relative block aspect-[3/4] w-full overflow-hidden rounded-[28px] bg-paper-3 text-left will-change-transform focus-visible:outline-offset-4 ${picked === d.id ? "outline-2 outline-offset-4 outline-white" : ""}`}
                style={{ transform: "translateX(calc(var(--off) * -4%)) scale(calc(1 - var(--far) * 0.14))" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={pub(pictureOf(d))} alt="" draggable={false} decoding="async" className="h-full w-full object-cover" />
                {d.film && i === front && !still && <Film src={pub(filmOf(d)!)} />}
                <span className="absolute inset-0 bg-linear-to-t from-black/75 via-transparent via-45% to-transparent" />
                <span className="absolute inset-0 bg-black" style={{ opacity: "calc(var(--far) * 0.45)" }} />
                {d.film && !only && (
                  <span className="absolute left-4 top-4 grid size-8 place-items-center rounded-full bg-black/60 text-white">
                    <Play className="size-3.5 fill-current" />
                  </span>
                )}
                <span className="absolute inset-x-5 bottom-4 text-[19px] font-medium tracking-[-0.01em] text-white">{d.name}</span>
              </button>
            </div>
          ))}
        </div>
        {[-1, 1].map((by) => (
          <button
            key={by}
            type="button"
            aria-label={by < 0 ? "Previous idea" : "Next idea"}
            disabled={front + by < 0 || front + by >= cards.length}
            onClick={() => go(front + by)}
            className={`icon-btn !absolute top-1/2 !size-11 -translate-y-1/2 !rounded-full !bg-black/65 !text-white opacity-0 transition-opacity hover:!bg-black focus-visible:opacity-100 disabled:!opacity-0 group-hover/row:opacity-100 pointer-coarse:hidden ${by < 0 ? "left-6" : "right-6"}`}
          >
            {by < 0 ? <ChevronLeft className="size-5" /> : <ChevronRight className="size-5" />}
          </button>
        ))}
      </div>
    </section>
  )
}

/** The clip of the card in front, over its first frame once it plays. */
export function Film({ src }: { src: string }) {
  const [playing, setPlaying] = useState(false)
  return <video src={src} muted loop autoPlay playsInline disablePictureInPicture tabIndex={-1} aria-hidden onPlaying={() => setPlaying(true)} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${playing ? "" : "opacity-0"}`} />
}
