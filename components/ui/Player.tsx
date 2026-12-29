"use client"

/**
 * Plays a clip, with controls of the studio's own: press the clip to play or pause it, drag the line to move through it.
 * They fade while it plays and come back when the pointer moves. In a small frame only the play button and the line show.
 */
import { useCallback, useEffect, useRef, useState, type Ref } from "react"
import { Loader2, Maximize2, Minimize2, Pause, Play, Volume2, VolumeX } from "lucide-react"

const REST = 1800
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
const BUTTON = "nodrag grid size-9 shrink-0 place-items-center rounded-full text-white transition-colors hover:bg-white/20 focus-visible:outline-white pointer-coarse:size-11"

interface Props {
  src: string
  label?: string
  /** plays at once, and again when it ends */
  auto?: boolean
  onSize?: (width: number, height: number) => void
  /** fills its frame, cutting the edges, instead of showing all of the clip */
  cover?: boolean
  ref?: Ref<HTMLVideoElement>
  className?: string
}

export function Player({ src, label, auto, onSize, cover, ref, className = "" }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const clip = useRef<HTMLVideoElement>(null)
  const line = useRef<HTMLInputElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [playing, setPlaying] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [muted, setMuted] = useState(false)
  const [full, setFull] = useState(false)
  const [awake, setAwake] = useState(true)

  const draw = useCallback(() => {
    const v = clip.current
    if (!v || !line.current) return
    const length = Number.isFinite(v.duration) ? v.duration : 0
    const at = length ? v.currentTime / length : 0
    line.current.value = String(at)
    line.current.style.setProperty("--at", `${at * 100}%`)
    line.current.setAttribute("aria-valuetext", `${clock(v.currentTime)} of ${clock(length)}`)
    if (time.current) time.current.textContent = `${clock(v.currentTime)} / ${clock(length)}`
  }, [])
  // drawn every frame while it plays, so the line glides
  useEffect(() => {
    if (!playing) return draw()
    let frame = requestAnimationFrame(function next() {
      draw()
      frame = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, draw])

  const wake = useCallback(() => {
    setAwake(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAwake(false), REST)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === box.current && Boolean(box.current))
    document.addEventListener("fullscreenchange", change)
    return () => document.removeEventListener("fullscreenchange", change)
  }, [])

  const toggle = () => {
    const v = clip.current
    if (!v) return
    wake()
    if (!v.paused) return v.pause()
    // one with sound playing elsewhere on the page stops
    document.querySelectorAll<HTMLVideoElement>("video[data-player]").forEach((x) => x !== v && x.pause())
    v.play().catch(() => undefined)
  }
  const sound = () => {
    if (clip.current) clip.current.muted = !clip.current.muted
  }
  const screen = () => {
    if (document.fullscreenElement) return void document.exitFullscreen()
    // an iPhone shows only the clip itself in full
    const v = clip.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    if (box.current?.requestFullscreen) box.current.requestFullscreen().catch(() => undefined)
    else v?.webkitEnterFullscreen?.()
  }

  const shown = !playing || awake
  return (
    <div
      ref={box}
      role="group"
      aria-label={label ? `Clip: ${label}` : "Clip"}
      onPointerMove={wake}
      onFocus={wake}
      onPointerLeave={(e) => e.pointerType === "mouse" && setAwake(false)}
      onKeyDown={(e) => {
        if (e.key !== "m" && e.key !== "f") return
        if (e.ctrlKey || e.metaKey || e.altKey) return
        e.stopPropagation()
        if (e.key === "m") sound()
        else screen()
      }}
      className={`group/player @container relative overflow-hidden bg-black ${playing && !awake ? "cursor-none" : ""} ${className}`}
    >
      <video
        data-player
        ref={(el) => {
          clip.current = el
          if (typeof ref === "function") ref(el)
          else if (ref) ref.current = el
        }}
        // a moment in, so a clip that isn't playing shows a frame
        src={auto ? src : `${src}#t=0.05`}
        autoPlay={auto}
        loop
        playsInline
        disablePictureInPicture
        preload={auto ? "auto" : "metadata"}
        onLoadedMetadata={(e) => {
          onSize?.(e.currentTarget.videoWidth, e.currentTarget.videoHeight)
          draw()
        }}
        onPlay={() => (setPlaying(true), wake())}
        onPause={() => setPlaying(false)}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onSeeked={draw}
        onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
        onError={() => setFailed(true)}
        className={`h-full w-full ${cover && !full ? "object-cover" : "object-contain"}`}
      />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="nodrag absolute inset-0 grid place-items-center focus-visible:-outline-offset-4">
        {failed ? (
          <span className="rounded-full bg-black/70 px-4 py-2 text-[13.5px] text-white">This clip didn&apos;t load</span>
        ) : waiting && playing ? (
          <Loader2 className="size-9 animate-spin text-white/90 [animation-delay:250ms]" />
        ) : (
          <span className={`grid size-16 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md transition-[opacity,scale] duration-200 ease-out group-hover/player:bg-black/60 @max-[260px]:size-12 ${playing ? "scale-125 opacity-0" : ""}`}>
            <Play className="size-6 translate-x-[2px] fill-current @max-[260px]:size-5" />
          </span>
        )}
      </button>
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-3 pb-1.5 pt-12 transition-opacity duration-300 @max-[260px]:px-2 ${shown && !failed ? "" : "opacity-0"}`}>
        <div className={`flex items-center gap-1 ${shown ? "*:pointer-events-auto" : ""}`}>
          <button type="button" onClick={toggle} aria-hidden tabIndex={-1} className={`${BUTTON} @max-[260px]:hidden`}>
            {playing ? <Pause className="size-[18px] fill-current" /> : <Play className="size-[18px] translate-x-px fill-current" />}
          </button>
          <input
            ref={line}
            type="range"
            min={0}
            max={1}
            step={0.001}
            defaultValue={0}
            aria-label="Position"
            className="player-line nodrag nopan"
            onChange={(e) => {
              const v = clip.current
              if (v && Number.isFinite(v.duration)) v.currentTime = Number(e.target.value) * v.duration
              e.target.style.setProperty("--at", `${Number(e.target.value) * 100}%`)
              wake()
            }}
            onKeyDown={(e) => {
              // a step of the arrows is a second
              const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
              const v = clip.current
              if (!by || !v) return
              e.preventDefault()
              e.stopPropagation()
              v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + by))
            }}
          />
          <span ref={time} aria-hidden className="px-1.5 text-[12.5px] tabular-nums text-white/90 @max-[340px]:hidden" />
          <button type="button" onClick={sound} aria-label={muted ? "Sound on" : "Sound off"} title={muted ? "Sound on" : "Sound off"} className={`${BUTTON} @max-[260px]:hidden`}>
            {muted ? <VolumeX className="size-[18px]" /> : <Volume2 className="size-[18px]" />}
          </button>
          <button type="button" onClick={screen} aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen" : "Full screen"} className={`${BUTTON} @max-[200px]:hidden`}>
            {full ? <Minimize2 className="size-[17px]" /> : <Maximize2 className="size-[17px]" />}
          </button>
        </div>
      </div>
    </div>
  )
}
