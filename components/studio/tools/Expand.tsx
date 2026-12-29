"use client"

/** A bigger frame around a picture, filled in by the model. */
import { useState } from "react"
import { createPortal } from "react-dom"
import { ratioOf, sidesTo } from "@/lib/picture"
import type { EditRequest } from "@/lib/store"
import { Segmented } from "@/components/ui/Segmented"
import { Go, useFit, Words } from "./stage"

const SHAPES = ["1:1", "4:5", "9:16", "3:2", "16:9", "21:9"]
const ZOOM = [{ value: "1", label: "Fit" }, { value: "1.25", label: "1.25x" }, { value: "1.5", label: "1.5x" }, { value: "2", label: "2x" }]

export function Expand({ area, url, width, height, price, onGo }: { area: HTMLElement; url: string; width: number; height: number; price: number; onGo: (req: Omit<EditRequest, "image">) => void }) {
  const [shape, setShape] = useState(() => (Math.abs(width / height - 16 / 9) < 0.1 ? "1:1" : "16:9"))
  const [zoom, setZoom] = useState("1")
  const [words, setWords] = useState("")
  const sides = sidesTo(width, height, ratioOf(shape), Number(zoom))
  const across = 1 + sides.left + sides.right
  const down = 1 + sides.top + sides.bottom
  const box = useFit(area, (width * across) / (height * down))
  const same = across < 1.02 && down < 1.02
  const go = () => !same && onGo({ tool: "expand", sides, prompt: words.trim() || undefined })

  return (
    <div className="space-y-4">
      {createPortal(
        <div className="absolute inset-0 grid place-items-center">
          <div className="fade relative rounded-lg bg-[repeating-conic-gradient(rgb(255_255_255/0.09)_0_25%,transparent_0_50%)] bg-[length:20px_20px] outline-2 outline-dashed outline-blue transition-[width,height] duration-300" style={{ width: box.w, height: box.h }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" draggable={false} className="absolute object-fill transition-all duration-300" style={{ left: `${(sides.left / across) * 100}%`, top: `${(sides.top / down) * 100}%`, width: `${100 / across}%`, height: `${100 / down}%` }} />
          </div>
        </div>,
        area,
      )}
      <div role="group" aria-label="Shape" className="grid grid-cols-3 gap-1.5">
        {SHAPES.map((s) => (
          <button key={s} type="button" aria-pressed={s === shape} onClick={() => setShape(s)} className={`chip justify-center ${s === shape ? "chip-active" : ""}`}>
            <span aria-hidden className="rounded-[2px] border-[1.5px] border-current" style={ratioOf(s) >= 1 ? { width: 14, height: 14 / ratioOf(s) } : { height: 14, width: 14 * ratioOf(s) }} />
            {s}
          </button>
        ))}
      </div>
      <Segmented small label="Zoom out" value={zoom} onChange={setZoom} items={ZOOM} />
      <Words value={words} onChange={setWords} placeholder="What to add around it (optional)" rows={2} onEnter={go} />
      <Go cost={price} disabled={same} onClick={go}>Expand</Go>
    </div>
  )
}
