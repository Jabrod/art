"use client"

/** The images under the prompt: what an image is made from, or where a clip starts and ends. */
import { ImagePlus, Loader2 } from "lucide-react"
import { addAssets, addFiles, removePart, useMaterials, type Part, type Slot } from "@/lib/materials"
import { Close } from "@/components/ui/Close"
import { AddMedia } from "./AddMedia"

function Tile({ part, slot, label, unused }: { part: Part; slot: Slot; label: string; unused?: string }) {
  return (
    <div className="pop group relative size-16 shrink-0 overflow-hidden rounded-xl bg-paper-3" title={unused ?? part.name ?? label}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={part.preview} alt={label} className={`h-full w-full object-cover ${unused ? "opacity-35" : ""}`} />
      {!part.asset && (
        <span role="status" aria-label="Uploading" className="absolute inset-0 grid place-items-center bg-black/50">
          <Loader2 className="size-4 animate-spin" />
        </span>
      )}
      <Close small label={`Remove ${label.toLowerCase()}`} className="!absolute right-0.5 top-0.5 !size-6 !bg-black/70 !text-white" onClick={() => removePart(slot, part.id)} />
    </div>
  )
}

/** References already added, dimmed when the model can't take that many. */
export function Refs({ takes, model }: { takes: number; model: string }) {
  const refs = useMaterials((s) => s.refs)
  if (!refs.length) return null
  return (
    <div className="flex gap-2 overflow-x-auto px-2 pb-2 pt-1 scroll-thin" role="group" aria-label="Made from">
      {refs.map((p, i) => (
        <Tile key={p.id} part={p} slot="refs" label={`Image ${i + 1}`} unused={i >= takes ? (takes ? `${model} takes ${takes}` : `${model} doesn't use images`) : undefined} />
      ))}
    </div>
  )
}

export function AddRefs() {
  const full = useMaterials((s) => s.refs.length >= 6)
  if (full) return null
  return (
    <AddMedia label="Add images to work from" className="chip" onFiles={(f) => void addFiles("refs", f)} onAssets={(a) => addAssets("refs", a)}>
      <ImagePlus className="size-3.5" /> Image
    </AddMedia>
  )
}

function Frame({ slot, label, unused }: { slot: "start" | "end"; label: string; unused?: string }) {
  const [part] = useMaterials((s) => s[slot])
  if (part)
    return (
      <span className="flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
        <Tile part={part} slot={slot} label={label} unused={unused} />
      </span>
    )
  return (
    <AddMedia label={`Add the ${label.toLowerCase()}`} multiple={false} className="grid size-16 place-items-center rounded-xl border border-dashed border-[var(--line-strong)] text-[11.5px] font-medium leading-4 text-[var(--muted)] transition-colors hover:border-ink/50 hover:text-ink" onFiles={(f) => void addFiles(slot, f.slice(0, 1))} onAssets={(a) => addAssets(slot, a)}>
      <span className="grid justify-items-center gap-1">
        <ImagePlus className="size-4" /> {label}
      </span>
    </AddMedia>
  )
}

/** A clip's first frame, and its last once there is a first. */
export function Frames({ takes, model }: { takes: number; model: string }) {
  const started = useMaterials((s) => s.start.length > 0)
  const ended = useMaterials((s) => s.end.length > 0)
  return (
    <div className="flex gap-2 px-2 pb-2 pt-1" role="group" aria-label="Frames">
      <Frame slot="start" label="Start" unused={takes < 1 ? `${model} doesn't use images` : undefined} />
      {(started || ended) && <Frame slot="end" label="End" unused={takes < 2 ? `${model} can't end on an image` : undefined} />}
    </div>
  )
}
