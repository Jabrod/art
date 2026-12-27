"use client"

/**
 * The stage behind the home, studio and sign-in screens. Each kind of work has its own scenes
 * (lib/artwork.ts), and changing kind changes the scene at once: a picture that drifts, a film, or
 * the wave of a voice. Where a kind has several, the next prompt types itself out and then its
 * picture comes up. With reduced motion everything stays still. It rests while the tab is hidden.
 *
 * Letters go straight to the page, not through React, and the caption already has its full size,
 * so nothing is laid out again while it types.
 */
import Link from "next/link"
import { memo, useEffect, useRef, useState } from "react"
import { pub } from "@/lib/app-state"
import { ARTWORK, SCENES, type Scene } from "@/lib/artwork"
import type { StudioKind } from "@/lib/kinds"
import { useReducedMotion } from "@/lib/motion"
import { Close } from "@/components/ui/Close"
import { Painted } from "@/components/ui/Logo"
import { StageSnow } from "./StageSnow"

const HOLD = 9000
const LETTER = 34
/** closed captions stay closed until the page is loaded again */
let closed = false
let made = 0

interface Props {
  /** none = every picture in turn */
  kind?: StudioKind
  /** given = the caption uses its prompt when pressed */
  onUse?: (prompt: string) => void
  /** no caption */
  plain?: boolean
  className?: string
}

export const Stage = memo(function Stage({ kind, onUse, plain, className = "" }: Props) {
  const reduce = useReducedMotion()
  const list = kind ? SCENES[kind] : ARTWORK
  const [at, setAt] = useState({ kind, i: 0 })
  if (at.kind !== kind) setAt({ kind, i: 0 })
  const scene = list[at.kind === kind ? at.i : 0]
  /** the scenes on screen: the one going and the one coming */
  const [up, setUp] = useState(() => [{ id: 0, scene, quick: false }])
  const [caption, setCaption] = useState(!closed && !plain)
  const words = useRef<HTMLSpanElement>(null)
  const last = useRef(kind)
  const first = useRef(scene)

  useEffect(() => {
    const turned = last.current !== kind
    last.current = kind
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const still = new Image()
    const ready = first.current === scene ? Promise.resolve() : ((still.src = pub(scene.src)), still.decode().catch(() => undefined))
    const show = () => live && setUp((cur) => (cur.at(-1)!.scene === scene ? cur : [cur.at(-1)!, { id: ++made, scene, quick: turned }]))
    const write = (n: number) => {
      if (words.current) words.current.textContent = scene.prompt.slice(0, n)
    }
    // the person changed kind: the picture answers first
    if (turned || reduce) ready.then(show)
    if (reduce) {
      write(scene.prompt.length)
      return () => void (live = false)
    }
    let n = 0
    write(0)
    const tick = () => {
      if (document.hidden) timer = setTimeout(tick, 1000)
      else if (n < scene.prompt.length) {
        write(++n)
        timer = setTimeout(tick, LETTER)
      } else
        ready.then(() => {
          if (!live) return
          show()
          if (list.length > 1) timer = setTimeout(() => setAt((cur) => ({ kind, i: (cur.i + 1) % list.length })), HOLD)
        })
    }
    timer = setTimeout(tick, turned ? 200 : LETTER)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [scene, reduce, kind, list])

  // the one underneath leaves once it's covered
  useEffect(() => {
    if (up.length < 2) return
    const t = setTimeout(() => setUp((cur) => cur.slice(-1)), 1800)
    return () => clearTimeout(t)
  }, [up])

  // the other kinds' first pictures, so a change shows at once
  useEffect(() => {
    if (!kind) return
    const t = setTimeout(() => Object.values(SCENES).forEach(([s]) => (new Image().src = pub(s.src))), 1500)
    return () => clearTimeout(t)
  }, [kind])

  const text = (
    <>
      <span className="grid h-10 w-16 shrink-0 place-items-center rounded-xl bg-white/10">
        <Painted className="h-6" />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="invisible [grid-area:1/1]">{scene.prompt}</span>
        <span ref={words} className="[grid-area:1/1]" />
        <span className="text-[12.5px] text-white/75">{scene.model}</span>
      </span>
    </>
  )
  const card = "flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1.5 text-left transition-colors"

  return (
    <div data-stage className={`absolute inset-x-0 top-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0" aria-hidden>
        {/* ends short of the edge, under solid ground, so no line of it shows there */}
        <div className="absolute inset-x-0 top-0 bottom-2 overflow-hidden">
          {up.map((u) => (
            <Backdrop key={u.id} low={plain} scene={u.scene} quick={u.quick} still={reduce} />
          ))}
        </div>
        {/* the page rises over the lower part, so type sits on a dark ground */}
        <div className="absolute inset-0 bg-[#04122a]/25" />
        <StageSnow kind={kind} />
        <div className="absolute inset-x-0 -bottom-px h-3/4 bg-linear-to-t from-paper from-3% via-paper/80 via-45% to-transparent" />
      </div>
      {caption && (
        <div aria-hidden={onUse ? undefined : true} className="fade absolute right-4 top-4 z-[2] flex max-w-[min(440px,calc(100%-2rem))] items-center gap-1 rounded-2xl bg-black/75 p-1.5 text-[13.5px] leading-5 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] sm:right-6 sm:top-6">
          {!onUse ? (
            <div className={card}>{text}</div>
          ) : scene.href ? (
            <Link href={scene.href} aria-label={`${scene.prompt}. ${scene.model}`} className={`${card} hover:bg-white/10`}>
              {text}
            </Link>
          ) : (
            <button type="button" onClick={() => onUse(scene.prompt)} aria-label={`Use this prompt: ${scene.prompt}`} className={`${card} hover:bg-white/10`}>
              {text}
            </button>
          )}
          {onUse && (
            <Close
              small
              label="Hide"
              className="mr-1"
              onClick={() => {
                closed = true
                setCaption(false)
              }}
            />
          )}
        </div>
      )}
    </div>
  )
})

/** One scene, coming up over the last. */
function Backdrop({ scene, quick, still, low }: { scene: Scene; quick: boolean; still: boolean; /** the title sits high here */ low?: boolean }) {
  const [playing, setPlaying] = useState(false)
  const film = scene.film && !still && !(globalThis.navigator as { connection?: { saveData?: boolean } } | undefined)?.connection?.saveData
  const cover = "absolute inset-0 h-full w-full object-cover"
  return (
    <div className="stage-scene absolute inset-0 bg-paper" style={quick ? { animationDuration: "650ms" } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pub(scene.src)} alt="" className={`${cover} ${scene.film ? "object-[62%_50%]" : "stage-image"}`} />
      {film && <video src={pub(scene.film!)} muted loop autoPlay playsInline disablePictureInPicture onPlaying={() => setPlaying(true)} className={`${cover} object-[62%_50%] transition-opacity duration-500 ${playing ? "" : "opacity-0"}`} />}
      {scene.wave && (
        <div className={`absolute inset-x-[4%] flex items-center justify-between gap-[3px] ${low ? "top-[4%] h-[20%]" : "top-[6%] h-[34%]"}`}>
          {scene.wave.map((h, i) => (
            <span key={i} className="voice-bar w-full max-w-2 rounded-full bg-sky" style={{ height: `${Math.max(5, h)}%`, animationDelay: `${i * -90}ms` }} />
          ))}
        </div>
      )}
    </div>
  )
}
