"use client"

/** Crop, turn, flip and tune a picture. All of it happens in the browser and costs nothing. */
import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { FlipHorizontal2, Loader2, RotateCw } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { bitmapOf, cropTo, dragCrop, finish, matrixOf, NO_LOOK, ratioOf, turned, type Look, type Rect } from "@/lib/picture"
import type { LibraryAsset } from "@/lib/store"
import { Range, useFit } from "./stage"

const SHAPES = ["Free", "1:1", "4:5", "3:2", "16:9", "9:16"]
const LOOKS: { id: keyof Look; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "contrast", label: "Contrast" },
  { id: "colour", label: "Colour" },
  { id: "warmth", label: "Warmth" },
]
const CORNERS = { nw: "left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize", ne: "right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize", sw: "bottom-0 left-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize", se: "bottom-0 right-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize" }

export function Adjust({ area, asset, url, onSave }: { area: HTMLElement; asset: LibraryAsset; url: string; onSave: (file: File) => Promise<unknown> }) {
  const [pic, setPic] = useState<ImageBitmap | null>(null)
  const [turn, setTurn] = useState(0)
  const [flip, setFlip] = useState(false)
  const [shape, setShape] = useState("Free")
  const [crop, setCrop] = useState<Rect>(cropTo(1, 1))
  const [look, setLook] = useState<Look>(NO_LOOK)
  const [busy, setBusy] = useState(false)
  const holder = useRef<HTMLDivElement>(null)
  const hand = useRef<{ corner: string; x: number; y: number; from: Rect } | null>(null)
  const size = pic ? (turn % 2 ? { w: pic.height, h: pic.width } : { w: pic.width, h: pic.height }) : { w: 1, h: 1 }
  const box = useFit(area, size.w / size.h, 12)
  const keep = shape === "Free" ? undefined : ratioOf(shape) / (size.w / size.h)
  const m = useMemo(() => matrixOf(look), [look])
  const touched = turn % 4 !== 0 || flip || crop.w < 0.999 || crop.h < 0.999 || Object.values(look).some(Boolean)

  useEffect(() => {
    let live = true
    bitmapOf(url).then((p) => live && setPic(p)).catch((e) => useApp.getState().toast(e.message, "error"))
    return () => {
      live = false
    }
  }, [url])

  useEffect(() => {
    if (!pic || !holder.current) return
    const c = turned(pic, turn, flip, 1600)
    c.className = "h-full w-full"
    holder.current.replaceChildren(c)
  }, [pic, turn, flip, box.w > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  // a new shape, or a quarter turn, starts from the biggest crop there is
  useEffect(() => {
    if (pic) setCrop(cropTo(size.w, size.h, shape === "Free" ? undefined : ratioOf(shape)))
  }, [pic, shape, size.w, size.h])

  const save = async () => {
    if (!pic) return
    setBusy(true)
    try {
      const { blob, type } = await finish(pic, { turn: turn % 4, flip, crop, look }, asset.mime ?? "image/png")
      const base = (asset.name ?? "image").replace(/\.\w+$/, "").replace(/-edit$/, "")
      await onSave(new File([blob], `${base}-edit.${type === "image/jpeg" ? "jpg" : "png"}`, { type }))
    } catch (e) {
      useApp.getState().toast(e instanceof Error ? e.message : "That couldn't be saved. Try again.", "error")
    } finally {
      setBusy(false)
    }
  }

  const grab = (corner: string) => (e: React.PointerEvent) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    hand.current = { corner, x: e.clientX, y: e.clientY, from: crop }
  }
  const drag = (e: React.PointerEvent) => {
    const h = hand.current
    if (h) setCrop(dragCrop(h.from, h.corner, (e.clientX - h.x) / box.w, (e.clientY - h.y) / box.h, keep))
  }
  const drop = () => (hand.current = null)
  const nudge = (corner: string) => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key]
    if (!by) return
    e.preventDefault()
    e.stopPropagation()
    setCrop((c) => dragCrop(c, corner, by[0], by[1], keep))
  }

  return (
    <div className="space-y-4">
      {createPortal(
        <div className="absolute inset-0 grid place-items-center">
          <svg aria-hidden className="absolute size-0">
            <filter id="look" colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={`${m.map(([r, g, b, o]) => `${r} ${g} ${b} 0 ${o}`).join(" ")} 0 0 0 1 0`} />
            </filter>
          </svg>
          {!pic && <Loader2 className="size-6 animate-spin text-ink/80" />}
          <div className="relative" style={{ width: box.w, height: box.h, visibility: pic ? "visible" : "hidden" }}>
            <div ref={holder} className="absolute inset-0" style={{ filter: "url(#look)" }} />
            <div className="absolute inset-0 overflow-hidden">
              <div className="absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.62)]" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} />
            </div>
            <div
              role="group"
              tabIndex={0}
              aria-label="Crop. Arrow keys move it."
              className="absolute cursor-move touch-none outline-1 outline-white"
              style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}
              onPointerDown={grab("all")}
              onPointerMove={drag}
              onPointerUp={drop}
              onPointerCancel={drop}
              onKeyDown={nudge("all")}
            >
              <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,transparent_calc(33.33%-0.5px),rgb(255_255_255/0.35)_33.33%,transparent_calc(33.33%+0.5px),transparent_calc(66.66%-0.5px),rgb(255_255_255/0.35)_66.66%,transparent_calc(66.66%+0.5px)),linear-gradient(to_bottom,transparent_calc(33.33%-0.5px),rgb(255_255_255/0.35)_33.33%,transparent_calc(33.33%+0.5px),transparent_calc(66.66%-0.5px),rgb(255_255_255/0.35)_66.66%,transparent_calc(66.66%+0.5px))]" />
              {Object.entries(CORNERS).map(([c, place]) => (
                <button key={c} type="button" aria-label={`${{ nw: "Top left", ne: "Top right", sw: "Bottom left", se: "Bottom right" }[c]} corner`} className={`absolute grid size-10 touch-none place-items-center ${place}`} onPointerDown={grab(c)} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} onKeyDown={nudge(c)}>
                  <span className="size-3.5 rounded-full bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.5)]" />
                </button>
              ))}
            </div>
          </div>
        </div>,
        area,
      )}
      <div className="flex gap-1.5">
        <button type="button" className="chip flex-1 justify-center" onClick={() => setTurn((t) => t + 1)}>
          <RotateCw className="size-3.5" /> Turn
        </button>
        <button type="button" aria-pressed={flip} className={`chip flex-1 justify-center ${flip ? "chip-active" : ""}`} onClick={() => setFlip((f) => !f)}>
          <FlipHorizontal2 className="size-3.5" /> Flip
        </button>
      </div>
      <div role="group" aria-label="Crop" className="grid grid-cols-3 gap-1.5">
        {SHAPES.map((s) => (
          <button key={s} type="button" aria-pressed={s === shape} onClick={() => setShape(s)} className={`chip justify-center ${s === shape ? "chip-active" : ""}`}>{s}</button>
        ))}
      </div>
      <div className="space-y-2">
        {LOOKS.map(({ id, label }) => (
          <Range key={id} label={label} value={look[id]} min={-100} max={100} onChange={(n) => setLook((l) => ({ ...l, [id]: n }))} onReset={() => setLook((l) => ({ ...l, [id]: 0 }))} />
        ))}
      </div>
      <button type="button" className="btn-primary !h-11 w-full" disabled={!touched || busy} onClick={save}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : "Save as new"}
      </button>
    </div>
  )
}
