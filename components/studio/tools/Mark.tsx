"use client"

/** Draw and write on a picture, or leave comments on it. The marks say what to change, or stay on the picture. */
import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowUpRight, Loader2, Pencil, Square, Type, Undo2, X } from "lucide-react"
import { commentsOf, drawMarks, INKS, over, textBox, type Mark as Drawn, type Spot } from "@/lib/marks"
import { bitmapOf, blobOf, turned } from "@/lib/picture"
import type { EditRequest, LibraryAsset } from "@/lib/store"
import { complain } from "@/lib/working"
import { Segmented } from "@/components/ui/Segmented"
import { Go, Range, Words } from "./stage"

type Pen = "pen" | "arrow" | "box" | "text"
const PENS = [
  { value: "pen" as const, label: "Draw", icon: Pencil },
  { value: "arrow" as const, label: "Arrow", icon: ArrowUpRight },
  { value: "box" as const, label: "Box", icon: Square },
  { value: "text" as const, label: "Text", icon: Type },
]
const COLOURS: Record<string, string> = { "#ff6a3d": "Orange", "#ffffff": "White", "#000000": "Black", "#5aa9ff": "Blue", "#ffd23f": "Yellow", "#2fbf71": "Green" }

interface Props {
  stage: HTMLElement
  asset: LibraryAsset
  url: string
  ratio: number
  /** absent: the marks can only be kept on the picture */
  price?: number
  comment?: boolean
  onGo: (req: Omit<EditRequest, "image">) => void
  onSave: (file: File) => Promise<unknown>
}

export function Mark({ stage, asset, url, ratio, price, comment, onGo, onSave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const now = useRef<Drawn | null>(null)
  /** the words being moved */
  const held = useRef<{ i: number; from: Spot; at: Spot; moved: boolean } | null>(null)
  const [marks, setMarks] = useState<Drawn[]>([])
  const [pen, setPen] = useState<Pen>("pen")
  const [color, setColor] = useState(INKS[0])
  const [size, setSize] = useState(20)
  const [words, setWords] = useState("")
  /** the words being typed, by their place in the list */
  const [typing, setTyping] = useState<number | null>(null)
  const [busy, setBusy] = useState<"go" | "save" | null>(null)
  const w = Math.round(ratio >= 1 ? 1600 : 1600 * ratio)
  const h = Math.round(ratio >= 1 ? 1600 / ratio : 1600)
  const [font] = useState(() => getComputedStyle(document.body).fontFamily)
  const thick = size / 2500
  const tall = size / 500

  const redraw = useCallback(() => {
    const c = canvas.current?.getContext("2d")
    if (!c) return
    c.clearRect(0, 0, w, h)
    drawMarks(c, [...marks.filter((_, i) => i !== typing), ...(now.current ? [now.current] : [])], font)
  }, [marks, typing, w, h, font])
  useEffect(redraw, [redraw])

  const undo = useCallback(() => {
    setTyping(null)
    setMarks((m) => m.slice(0, -1))
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "z" || !(e.ctrlKey || e.metaKey) || /TEXTAREA|INPUT/.test((e.target as Element).tagName)) return
      e.preventDefault()
      undo()
    }
    document.addEventListener("keydown", key)
    return () => document.removeEventListener("keydown", key)
  }, [undo])

  const at = (e: { clientX: number; clientY: number }): Spot => {
    const r = canvas.current!.getBoundingClientRect()
    const part = (n: number) => Math.max(0, Math.min(1, n))
    return [part((e.clientX - r.left) / r.width), part((e.clientY - r.top) / r.height)]
  }
  const wordsAt = ([x, y]: Spot) => {
    const c = canvas.current!.getContext("2d")!
    return marks.findLastIndex((m) => {
      if (m.kind !== "text") return false
      const b = textBox(c, m, font)
      return x * w >= b.x - 8 && x * w <= b.x + b.w + 8 && y * h >= b.y && y * h <= b.y + b.h
    })
  }
  const endTyping = () => {
    setTyping(null)
    setMarks((all) => all.filter((m) => m.kind !== "text" || m.text.trim()))
  }

  const down = (e: React.PointerEvent) => {
    if (e.button) return
    const spot = at(e)
    if (comment) {
      return setMarks((all) => [...all, { kind: "pin", at: spot, text: "" }])
    }
    if (pen === "text") {
      if (typing !== null) return endTyping()
      const i = wordsAt(spot)
      if (i >= 0) {
        e.currentTarget.setPointerCapture(e.pointerId)
        held.current = { i, from: spot, at: (marks[i] as Extract<Drawn, { kind: "text" }>).at, moved: false }
        return
      }
      setMarks([...marks, { kind: "text", color, size: tall, at: [spot[0], Math.max(0, spot[1] - (tall * Math.max(w, h) * 0.6) / h)], text: "" }])
      return setTyping(marks.length)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    now.current = { kind: pen, color, size: thick, points: [spot] }
    redraw()
  }
  const move = (e: React.PointerEvent) => {
    const t = held.current
    if (t) {
      const [x, y] = at(e)
      if (Math.hypot(x - t.from[0], y - t.from[1]) > 0.006) t.moved = true
      if (t.moved) setMarks((all) => all.map((m, i) => (i === t.i && m.kind === "text" ? { ...m, at: [t.at[0] + x - t.from[0], t.at[1] + y - t.from[1]] } : m)))
      return
    }
    const m = now.current
    if (!m || m.kind === "text" || m.kind === "pin") return
    if (m.kind === "pen") {
      const all = e.nativeEvent.getCoalescedEvents?.() ?? []
      m.points.push(...(all.length ? all : [e]).map(at))
    } else m.points = [m.points[0], at(e)]
    redraw()
  }
  const up = () => {
    if (held.current) {
      if (!held.current.moved) setTyping(held.current.i)
      held.current = null
      return
    }
    const m = now.current
    now.current = null
    // a box or an arrow needs two ends
    if (m && (m.kind === "pen" || ("points" in m && m.points.length > 1))) setMarks((all) => [...all, m])
    else redraw()
  }

  const drawn = marks.some((m) => m.kind !== "text" || m.text.trim())
  const said = comment ? marks.length > 0 && marks.every((m) => m.kind === "pin" && m.text.trim()) : drawn
  const flat = async (side: number) => {
    const c = turned(await bitmapOf(url), 0, false, side)
    drawMarks(c.getContext("2d")!, marks, font)
    return c
  }
  const go = async () => {
    if (!said || busy) return
    setBusy("go")
    try {
      const mask = (await flat(1600)).toDataURL("image/jpeg", 0.88).split(",")[1]
      onGo({ tool: "mark", mask, prompt: comment ? commentsOf(marks) : words.trim() || undefined })
    } catch (e) {
      complain(e)
    } finally {
      setBusy(null)
    }
  }
  const save = async () => {
    setBusy("save")
    try {
      const jpeg = asset.mime === "image/jpeg"
      const type = jpeg ? "image/jpeg" : "image/png"
      const base = (asset.name ?? "image").replace(/\.\w+$/, "").replace(/-marked$/, "")
      await onSave(new File([await blobOf(await flat(8192), type, 0.95)], `${base}-marked.${jpeg ? "jpg" : "png"}`, { type }))
    } catch (e) {
      complain(e)
    } finally {
      setBusy(null)
    }
  }

  const open = typing === null ? undefined : (marks[typing] as Extract<Drawn, { kind: "text" }> | undefined)
  const long = Math.max(w, h) / w
  return (
    <div className="space-y-4">
      {createPortal(
        <div className="absolute inset-0 [container-type:inline-size]">
          <canvas
            ref={canvas}
            width={w}
            height={h}
            aria-label={comment ? "Press where something should change" : "Draw on the picture"}
            className={`absolute inset-0 h-full w-full touch-none rounded-[inherit] ${!comment && pen === "text" ? "cursor-text" : "cursor-crosshair"}`}
            // the words just added keep the typing
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => {
              now.current = held.current = null
              redraw()
            }}
          />
          {open && (
            <textarea
              autoFocus
              rows={1}
              value={open.text}
              aria-label="Words on the picture"
              onChange={(e) => setMarks((all) => all.map((m, i) => (i === typing ? { ...open, text: e.target.value } : m)))}
              onKeyDown={(e) => {
                if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)) {
                  e.preventDefault()
                  e.stopPropagation()
                  endTyping()
                }
              }}
              className="absolute min-w-[2ch] resize-none overflow-hidden whitespace-pre bg-transparent font-semibold outline-1 outline-dashed outline-blue [field-sizing:content]"
              style={{ left: `${open.at[0] * 100}%`, top: `${open.at[1] * 100}%`, color: open.color, fontSize: `${open.size * long * 100}cqw`, lineHeight: 1.25, caretColor: open.color }}
            />
          )}
        </div>,
        stage,
      )}
      {comment ? (
        <>
          {!marks.length && <p className="text-[14px] text-[var(--muted)]">Press the picture where something should change</p>}
          <ol className="space-y-2">
            {marks.map((m, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-2 grid size-7 shrink-0 place-items-center rounded-full bg-act text-[13px] font-bold text-on">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <Words value={m.kind === "pin" ? m.text : ""} onChange={(text) => setMarks((all) => all.map((x, j) => (j === i && x.kind === "pin" ? { ...x, text } : x)))} placeholder="What should change here" rows={1} auto onEnter={go} />
                </span>
                <button type="button" className="icon-btn mt-1.5 shrink-0" aria-label={`Remove comment ${i + 1}`} title="Remove" onClick={() => setMarks((all) => all.filter((_, j) => j !== i))}>
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <Segmented small label="Draw with" value={pen} onChange={(p) => (endTyping(), setPen(p))} items={PENS} />
          <div className="flex items-center gap-1">
            <div role="group" aria-label="Colour" className="flex gap-0.5">
              {INKS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={COLOURS[c]}
                  title={COLOURS[c]}
                  aria-pressed={c === color}
                  onClick={() => {
                    setColor(c)
                    if (open) setMarks((all) => all.map((m, i) => (i === typing ? { ...open, color: c } : m)))
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="grid size-9 place-items-center rounded-full"
                >
                  <span className={`size-6 rounded-full shadow-[inset_0_0_0_1px_var(--line-strong)] ${c === color ? "outline-2 outline-offset-2 outline-white" : ""}`} style={{ background: c, color: over(c) }} />
                </button>
              ))}
            </div>
            <button type="button" className="icon-btn ml-auto shrink-0" title="Undo" aria-label="Undo" disabled={!marks.length} onClick={undo}>
              <Undo2 className="size-4" />
            </button>
          </div>
          <Range
            label="Size"
            value={size}
            min={6}
            max={60}
            onChange={(n) => {
              setSize(n)
              if (open) setMarks((all) => all.map((m, i) => (i === typing ? { ...open, size: n / 500 } : m)))
            }}
          />
          {price !== undefined && <Words value={words} onChange={setWords} placeholder="What should change (optional)" rows={2} onEnter={go} />}
        </>
      )}
      {price !== undefined && (
        <Go cost={price} disabled={!said || Boolean(busy)} onClick={go}>
          {busy === "go" ? <Loader2 className="size-4 animate-spin" /> : "Change it"}
        </Go>
      )}
      {!comment && (
        <button type="button" className={`${price === undefined ? "btn-primary" : "btn-ghost"} !h-11 w-full`} disabled={!drawn || Boolean(busy)} onClick={save}>
          {busy === "save" ? <Loader2 className="size-4 animate-spin" /> : "Keep the marks on it"}
        </button>
      )}
    </div>
  )
}
