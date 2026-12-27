"use client"

/** Every model the API offers, under the kind of work it does. Picking one sets up the composer. */
import { memo } from "react"
import { KIND, STUDIO_KINDS, type StudioKind } from "@/lib/kinds"
import type { Models } from "@/lib/store"
import { KindArt } from "@/components/ui/KindArt"
import { modelRows } from "@/components/ui/ModelPicker"

export const ModelWall = memo(function ModelWall({ models, picked, onPick }: { models: Models; picked: Record<StudioKind, string | undefined>; onPick: (kind: StudioKind, id: string) => void }) {
  return (
    <section aria-labelledby="models" className="mt-16">
      <h2 id="models" className="font-display text-3xl">
        Models
      </h2>
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
        {STUDIO_KINDS.map((k) => {
          const rows = modelRows(models, k)
          if (rows.length === 0) return null
          return (
            <div key={k} data-kind={k} className="min-w-0">
              <KindArt kind={k} className="aspect-[16/9] w-full rounded-2xl" />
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
