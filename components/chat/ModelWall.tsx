"use client"

/** Every model the API offers, under something it made. Picking one sets up the composer. */
import { memo } from "react"
import { pub } from "@/lib/app-state"
import { KIND, STUDIO_KINDS, type StudioKind } from "@/lib/kinds"
import type { Models } from "@/lib/store"
import { Film } from "@/components/studio/Designs"
import { useReducedMotion } from "@/lib/motion"
import { modelRows } from "@/components/ui/ModelPicker"

/** Made in the Studio: a picture for each kind, and the clip it is the first frame of. */
const SHOWN: Record<StudioKind, { picture: string; film?: string }> = {
  chat: { picture: "/art/studio-desk.webp" },
  image: { picture: "/art/designs/scrapbook.webp" },
  video: { picture: "/art/designs/paper-world.webp", film: "/art/designs/paper-world.mp4" },
  audio: { picture: "/art/microphone.webp" },
}

export const ModelWall = memo(function ModelWall({ models, kind, picked, onKind, onPick }: { models: Models; kind: StudioKind; picked: Record<StudioKind, string | undefined>; onKind: (kind: StudioKind) => void; onPick: (kind: StudioKind, id: string) => void }) {
  const still = useReducedMotion()
  return (
    <section aria-labelledby="models" className="mt-16">
      <h2 id="models" className="font-display text-3xl">
        Models
      </h2>
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
        {STUDIO_KINDS.map((k) => {
          const rows = modelRows(models, k)
          if (rows.length === 0) return null
          const { picture, film } = SHOWN[k]
          return (
            <div key={k} data-kind={k} className="min-w-0">
              <button type="button" aria-pressed={k === kind} aria-label={KIND[k].label} onClick={() => onKind(k)} className={`group/art relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-paper-3 focus-visible:outline-offset-4 ${k === kind ? "outline-2 outline-offset-4 outline-white" : ""}`}>
                <span className="absolute inset-0 transition-transform duration-500 ease-out group-hover/art:scale-[1.04]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pub(picture)} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover" />
                  {film && !still && <Film src={pub(film)} />}
                </span>
              </button>
              <h3 className="mt-3 flex items-baseline justify-between px-2 text-[17px] font-semibold">
                {KIND[k].label} <span className="text-[14px] font-medium text-[var(--faint)]">{rows.length}</span>
              </h3>
              <ul className="mt-1">
                {rows.map((r) => {
                  const on = picked[k] === r.id
                  return (
                    <li key={r.id}>
                      <button type="button" aria-pressed={on} onClick={() => onPick(k, r.id)} title={[r.vendor, r.price].filter(Boolean).join(", ")} className={`w-full rounded-lg px-2 py-1.5 text-left text-[14px] leading-5 transition-colors ${on ? "bg-blue/15 font-medium text-blue" : "text-ink/90 hover:bg-ink/10 hover:text-ink"}`}>
                        {r.label}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </section>
  )
})
