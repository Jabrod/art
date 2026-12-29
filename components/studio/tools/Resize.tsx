"use client"

/** An exact size: what doesn't fit is cut off here for free, or the model fills in what is missing. */
import { useState } from "react"
import { createPortal } from "react-dom"
import { Loader2 } from "lucide-react"
import { bitmapOf, resized, sidesTo } from "@/lib/picture"
import type { EditRequest, LibraryAsset } from "@/lib/store"
import { complain } from "@/lib/working"
import { Segmented } from "@/components/ui/Segmented"
import { Go, useFit } from "./stage"

const SIZES: [label: string, w: number, h: number][] = [
  ["Instagram post", 1080, 1350],
  ["Story or reel", 1080, 1920],
  ["Square", 1080, 1080],
  ["YouTube thumbnail", 1280, 720],
  ["X post", 1600, 900],
  ["LinkedIn banner", 1584, 396],
  ["Pinterest pin", 1000, 1500],
  ["A4 page", 2480, 3508],
]
const HOW = [
  { value: "fill" as const, label: "Fill in" },
  { value: "crop" as const, label: "Cut off" },
]
const MOST = 4096

export function Resize({ area, asset, url, width, height, price, onGo, onSave }: { area: HTMLElement; asset: LibraryAsset; url: string; width: number; height: number; /** absent: no model can fill in */ price?: number; onGo: (req: Omit<EditRequest, "image">) => void; onSave: (file: File) => Promise<unknown> }) {
  const [w, setW] = useState(String(width))
  const [h, setH] = useState(String(height))
  const [how, setHow] = useState<"fill" | "crop">(price === undefined ? "crop" : "fill")
  const [busy, setBusy] = useState(false)
  const [to, tall] = [Number(w), Number(h)]
  const fine = Number.isInteger(to) && Number.isInteger(tall) && to >= 16 && tall >= 16 && to <= MOST && tall <= MOST
  const ratio = fine ? to / tall : width / height
  const same = Math.abs(ratio / (width / height) - 1) < 0.01
  const fill = how === "fill" && !same
  const sides = sidesTo(width, height, ratio)
  const across = 1 + sides.left + sides.right
  const down = 1 + sides.top + sides.bottom
  const box = useFit(area, ratio)
  const go = async () => {
    if (fill) return onGo({ tool: "expand", sides, size: { width: to, height: tall } })
    setBusy(true)
    try {
      const { blob, type } = await resized(await bitmapOf(url), to, tall, asset.mime ?? "image/png")
      const base = (asset.name ?? "image").replace(/\.\w+$/, "").replace(/-\d+x\d+$/, "")
      await onSave(new File([blob], `${base}-${to}x${tall}.${type === "image/jpeg" ? "jpg" : "png"}`, { type }))
    } catch (e) {
      complain(e)
    } finally {
      setBusy(false)
    }
  }
  const number = (label: string, value: string, set: (v: string) => void) => (
    <label className="min-w-0 flex-1 text-[13px] text-[var(--muted)]">
      {label}
      <input inputMode="numeric" value={value} onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 4))} className="field mt-1 block h-10 w-full tabular-nums max-sm:text-[16px]" />
    </label>
  )

  return (
    <div className="space-y-4">
      {createPortal(
        <div className="absolute inset-0 grid place-items-center">
          <div className="fade relative overflow-hidden rounded-lg bg-[repeating-conic-gradient(rgb(255_255_255/0.09)_0_25%,transparent_0_50%)] bg-[length:20px_20px] outline-2 outline-dashed outline-blue transition-[width,height] duration-300" style={{ width: box.w, height: box.h }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" draggable={false} className={`absolute transition-all duration-300 ${fill ? "object-fill" : "object-cover"}`} style={fill ? { left: `${(sides.left / across) * 100}%`, top: `${(sides.top / down) * 100}%`, width: `${100 / across}%`, height: `${100 / down}%` } : { left: 0, top: 0, width: "100%", height: "100%" }} />
          </div>
        </div>,
        area,
      )}
      <div role="group" aria-label="Sizes" className="flex flex-wrap gap-1.5">
        {SIZES.map(([label, a, b]) => (
          <button key={label} type="button" aria-pressed={to === a && tall === b} title={`${a} × ${b}`} onClick={() => (setW(String(a)), setH(String(b)))} className={`chip ${to === a && tall === b ? "chip-active" : ""}`}>
            <span aria-hidden className="shrink-0 rounded-[2px] border-[1.5px] border-current" style={a >= b ? { width: 14, height: Math.max(4, (14 * b) / a) } : { height: 14, width: (14 * a) / b }} />
            {label}
          </button>
        ))}
      </div>
      <div className="flex items-end gap-2">
        {number("Width", w, setW)}
        <span className="pb-2.5 text-[var(--muted)]">×</span>
        {number("Height", h, setH)}
      </div>
      {!fine && <p role="alert" className="text-[13px] text-act">Use sizes from 16 to {MOST}.</p>}
      {price !== undefined && !same && <Segmented small label="What doesn't fit" value={how} onChange={setHow} items={HOW} />}
      {fill ? (
        <Go cost={price} disabled={!fine} onClick={go}>Resize</Go>
      ) : (
        <button type="button" className="btn-primary !h-11 w-full" disabled={!fine || busy || (to === width && tall === height)} onClick={go}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : "Resize"}
        </button>
      )}
    </div>
  )
}
