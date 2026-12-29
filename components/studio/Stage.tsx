"use client"

/**
 * The stage behind the home, studio and sign-in screens. Each kind of work has its own scenes
 * (lib/artwork.ts), and changing kind changes the scene at once: a picture, a film, or
 * the wave of a voice. Where a kind has several they take turns. With reduced motion everything stays
 * still. It rests while the tab is hidden.
 */
import { memo, useEffect, useRef, useState } from "react"
import { pub } from "@/lib/app-state"
import { ARTWORK, SCENES, type Scene } from "@/lib/artwork"
import type { StudioKind } from "@/lib/kinds"
import { useReducedMotion } from "@/lib/motion"
import { StageSnow } from "./StageSnow"

const HOLD = 16000
let made = 0

interface Props {
  /** none = every picture in turn */
  kind?: StudioKind
  /** the title sits high on it */
  low?: boolean
  /** a picture whose colours fill the stage in place of its scene */
  wash?: string
  className?: string
}

export const Stage = memo(function Stage({ kind, low, wash, className = "" }: Props) {
  const reduce = useReducedMotion()
  const list = kind ? SCENES[kind] : ARTWORK
  const [at, setAt] = useState({ kind, i: 0 })
  if (at.kind !== kind) setAt({ kind, i: 0 })
  const scene = list[at.kind === kind ? at.i : 0]
  /** the scenes on screen: the one going and the one coming */
  const [up, setUp] = useState(() => [{ id: 0, scene, quick: false }])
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
    ready.then(() => {
      if (!live) return
      show()
      if (reduce || list.length < 2) return
      const next = () => (document.hidden ? (timer = setTimeout(next, 1000)) : setAt((cur) => ({ kind, i: (cur.i + 1) % list.length })))
      timer = setTimeout(next, HOLD)
    })
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [scene, reduce, kind, list])

  // the one underneath leaves once it's covered
  useEffect(() => {
    if (up.length < 2) return
    const t = setTimeout(() => setUp((cur) => cur.slice(-1)), 700)
    return () => clearTimeout(t)
  }, [up])

  // the other kinds' first pictures, so a change shows at once
  useEffect(() => {
    if (!kind) return
    const t = setTimeout(() => Object.values(SCENES).forEach(([s]) => (new Image().src = pub(s.src))), 1500)
    return () => clearTimeout(t)
  }, [kind])

  return (
    <div data-stage className={`absolute inset-x-0 top-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0" aria-hidden>
        {/* ends short of the edge, under solid ground, so no line of it shows there */}
        <div className="absolute inset-x-0 top-0 bottom-2 overflow-hidden">
          {up.map((u) => (
            <Backdrop key={u.id} low={low} scene={u.scene} quick={u.quick} still={reduce} />
          ))}
          {wash && (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={wash} src={pub(wash)} alt="" className="stage-scene absolute inset-0 h-full w-full scale-125 object-cover blur-3xl brightness-[0.55] saturate-150" />
          )}
        </div>
        {/* the page rises over the lower part, so type sits on a dark ground */}
        <div className="absolute inset-0 bg-[#04122a]/25" />
        <StageSnow kind={kind} />
        <div className="absolute inset-x-0 -bottom-px h-3/4 bg-linear-to-t from-paper from-3% via-paper/80 via-45% to-transparent" />
      </div>
    </div>
  )
})

/** One scene, coming up over the last. */
function Backdrop({ scene, quick, still, low }: { scene: Scene; quick: boolean; still: boolean; /** the title sits high here */ low?: boolean }) {
  const [playing, setPlaying] = useState(false)
  const film = scene.film && !still && !(globalThis.navigator as { connection?: { saveData?: boolean } } | undefined)?.connection?.saveData
  const cover = "absolute inset-0 h-full w-full object-cover"
  return (
    <div className="stage-scene absolute inset-0 bg-paper" style={quick ? { animationDuration: "300ms" } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pub(scene.src)} alt="" className={`${cover} ${scene.film ? "object-[62%_50%]" : ""}`} />
      {film && <video src={pub(scene.film!)} muted loop autoPlay playsInline disablePictureInPicture onPlaying={() => setPlaying(true)} className={`${cover} object-[62%_50%] transition-opacity duration-500 ${playing ? "" : "opacity-0"}`} />}
      {scene.wave && (
        <div className={`absolute inset-x-[4%] flex items-center justify-between gap-[3px] ${low ? "top-[4%] h-[20%]" : "top-[6%] h-[34%]"}`}>
          {scene.wave.map((h, i) => (
            <span key={i} className="w-full max-w-2 rounded-full bg-sky" style={{ height: `${Math.max(5, h)}%` }} />
          ))}
        </div>
      )}
    </div>
  )
}
