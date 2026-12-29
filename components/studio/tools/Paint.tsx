"use client"

/** Paint over a part of a picture, then change it or take it out. */
import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Brush, Eraser, Undo2 } from "lucide-react"
import type { EditRequest } from "@/lib/store"
import { Segmented } from "@/components/ui/Segmented"
import { Go, Range, Words } from "./stage"

interface Stroke {
  rub: boolean
  /** across, as a part of the picture's longer side */
  size: number
  points: [number, number][]
}

function draw(c: CanvasRenderingContext2D, strokes: Stroke[], paint: string, rub: (c: CanvasRenderingContext2D) => void) {
  const { width: w, height: h } = c.canvas
  c.lineCap = c.lineJoin = "round"
  for (const s of strokes) {
    c.save()
    c.strokeStyle = c.fillStyle = paint
    if (s.rub) rub(c)
    c.lineWidth = s.size * Math.max(w, h)
    c.beginPath()
    const [first, ...rest] = s.points
    if (!rest.length) {
      c.arc(first[0] * w, first[1] * h, c.lineWidth / 2, 0, 7)
      c.fill()
    } else {
      c.moveTo(first[0] * w, first[1] * h)
      for (const p of rest) c.lineTo(p[0] * w, p[1] * h)
      c.stroke()
    }
    c.restore()
  }
}

export function Paint({ stage, ratio, prices, erase, onGo }: { stage: HTMLElement; ratio: number; prices: { fill: number; erase: number }; /** only to take things out */ erase?: boolean; onGo: (req: Omit<EditRequest, "image">) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const now = useRef<Stroke | null>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [size, setSize] = useState(12)
  const [rub, setRub] = useState(false)
  const [words, setWords] = useState("")
  const w = Math.round(ratio >= 1 ? 1024 : 1024 * ratio)
  const h = Math.round(ratio >= 1 ? 1024 / ratio : 1024)
  const painted = strokes.some((s) => !s.rub)

  const redraw = useCallback(() => {
    const c = canvas.current?.getContext("2d")
    if (!c) return
    c.clearRect(0, 0, w, h)
    draw(c, now.current ? [...strokes, now.current] : strokes, "#ff6a3d", (x) => (x.globalCompositeOperation = "destination-out"))
  }, [strokes, w, h])
  useEffect(redraw, [redraw])

  useEffect(() => {
    const undo = (e: KeyboardEvent) => {
      if (e.key !== "z" || !(e.ctrlKey || e.metaKey) || /TEXTAREA|INPUT/.test((e.target as Element).tagName)) return
      e.preventDefault()
      setStrokes((s) => s.slice(0, -1))
    }
    document.addEventListener("keydown", undo)
    return () => document.removeEventListener("keydown", undo)
  }, [])

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = canvas.current!.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
  }
  const follow = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    const d = (size / 100) * Math.max(r.width, r.height)
    Object.assign(ring.current!.style, { width: `${d}px`, height: `${d}px`, transform: `translate(${e.clientX - r.left - d / 2}px, ${e.clientY - r.top - d / 2}px)`, opacity: "1" })
  }

  const go = (tool: "fill" | "erase") => {
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    const x = c.getContext("2d")!
    x.fillStyle = "#000"
    x.fillRect(0, 0, w, h)
    draw(x, strokes, "#fff", (y) => (y.strokeStyle = y.fillStyle = "#000"))
    onGo({ tool, prompt: tool === "fill" ? words.trim() : undefined, mask: c.toDataURL("image/png").split(",")[1] })
  }

  return (
    <div className="space-y-4">
      {createPortal(
        <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
          <canvas
            ref={canvas}
            width={w}
            height={h}
            aria-label="Paint over the part to change"
            className="absolute inset-0 h-full w-full cursor-none touch-none opacity-60"
            onPointerDown={(e) => {
              if (e.button) return
              e.currentTarget.setPointerCapture(e.pointerId)
              now.current = { rub, size: size / 100, points: [at(e)] }
              follow(e)
              redraw()
            }}
            onPointerMove={(e) => {
              follow(e)
              if (!now.current) return
              const all = e.nativeEvent.getCoalescedEvents?.() ?? []
              now.current.points.push(...(all.length ? all : [e]).map(at))
              redraw()
            }}
            onPointerUp={(e) => {
              if (now.current) {
                const done = now.current
                now.current = null
                setStrokes((s) => [...s, done])
              }
              if (e.pointerType !== "mouse") ring.current!.style.opacity = "0"
            }}
            onPointerCancel={() => {
              now.current = null
              redraw()
            }}
            onPointerLeave={() => (ring.current!.style.opacity = "0")}
          />
          <div ref={ring} aria-hidden className="pointer-events-none absolute left-0 top-0 rounded-full border-2 border-white opacity-0 shadow-[0_0_0_1px_rgb(0_0_0/0.6)]" />
        </div>,
        stage,
      )}
      <div className="flex items-center gap-2">
        <Segmented small label="Brush" value={rub ? "rub" : "paint"} onChange={(v) => setRub(v === "rub")} items={[{ value: "paint", label: "Paint", icon: Brush }, { value: "rub", label: "Rub out", icon: Eraser }]} />
        <button type="button" className="icon-btn ml-auto" title="Undo" aria-label="Undo" disabled={!strokes.length} onClick={() => setStrokes((s) => s.slice(0, -1))}>
          <Undo2 className="size-4" />
        </button>
      </div>
      <Range label="Size" value={size} min={2} max={40} onChange={setSize} />
      {erase ? (
        <Go cost={prices.erase} disabled={!painted} onClick={() => go("erase")}>Erase</Go>
      ) : (
        <>
          <Words value={words} onChange={setWords} placeholder="What should be there instead" rows={2} onEnter={() => painted && words.trim() && go("fill")} />
          <Go cost={prices.fill} disabled={!painted || !words.trim()} onClick={() => go("fill")}>Replace</Go>
        </>
      )}
    </div>
  )
}
