"use client"

import { useRef, useState } from "react"
import { Pause, Play } from "lucide-react"
import { fmtDuration } from "@/lib/media"

/** A voice clip: play, and a slider for where it is. */
export function AudioPlayer({ src, durationMs, label }: { src: string; durationMs?: number; label?: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [length, setLength] = useState((durationMs ?? 0) / 1000)
  return (
    <div data-kind="audio" className="nodrag flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-paper-3 p-2.5 text-ink">
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setAt(0)}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setLength(e.currentTarget.duration)}
      />
      <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-on transition-transform active:scale-90" aria-label={playing ? "Pause" : `Play${label ? `: ${label.slice(0, 60)}` : ""}`} onClick={() => (playing ? ref.current?.pause() : ref.current?.play().catch(() => undefined))}>
        {playing ? <Pause className="size-4 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}
      </button>
      <input
        type="range"
        min={0}
        max={length || 1}
        step={0.05}
        value={at}
        onChange={(e) => {
          const t = Number(e.target.value)
          setAt(t)
          if (ref.current) ref.current.currentTime = t
        }}
        aria-label="Position"
        className="h-1.5 min-w-0 flex-1 cursor-pointer"
      />
      <span className="shrink-0 pr-1 text-[12px] font-medium tabular-nums">{fmtDuration((playing || at > 0 ? at : length) * 1000) || "0:00"}</span>
    </div>
  )
}
