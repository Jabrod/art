"use client"

/**
 * The edge between two parts of the studio: drag it to share the room out differently, double-click it to put it back.
 * Dragged well past its smallest, the part closes. Widths are CSS variables on the page (`--w-<name>`), so nothing is
 * drawn again while dragging, and are kept in this browser. Each part clamps its own width, so the rest always has room.
 */
import { useLayoutEffect, useRef } from "react"

const key = (name: string) => `jabrod-art-width-${name}`
const root = () => document.documentElement

function keepWidth(name: string, width: number | null) {
  if (width === null) root().style.removeProperty(`--w-${name}`)
  else root().style.setProperty(`--w-${name}`, `${Math.round(width)}px`)
}
function store(name: string, width: number | null) {
  try {
    if (width === null) localStorage.removeItem(key(name))
    else localStorage.setItem(key(name), String(Math.round(width)))
  } catch {}
}

interface Props {
  name: string
  label: string
  /** which side of the part it is on */
  side: "left" | "right"
  /** the smallest it gets; 60 px under that it closes */
  min: number
  onShut?: () => void
  /** when it shows, such as "max-lg:hidden" */
  className?: string
}

export function Resizer({ name, label, side, min, onShut, className = "" }: Props) {
  const bar = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; from: number; to: number } | null>(null)
  const part = () => bar.current!.offsetParent as HTMLElement

  useLayoutEffect(() => {
    try {
      const kept = Number(localStorage.getItem(key(name)))
      if (kept >= min) keepWidth(name, kept)
    } catch {}
  }, [name, min])

  const end = () => {
    if (!drag.current) return
    const { to, from } = drag.current
    drag.current = null
    delete root().dataset.resizing
    if (to === from) return
    if (onShut && to < min - 60) {
      // opened again, it is as wide as it was
      onShut()
      return keepWidth(name, from)
    }
    const now = part().getBoundingClientRect().width
    keepWidth(name, now)
    store(name, now)
  }

  return (
    <div
      ref={bar}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      tabIndex={0}
      title="Drag to resize"
      className={`resizer ${side === "left" ? "-left-1" : "-right-1"} ${className}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        const from = part().getBoundingClientRect().width
        drag.current = { x: e.clientX, from, to: from }
        root().dataset.resizing = ""
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        d.to = d.from + (e.clientX - d.x) * (side === "right" ? 1 : -1)
        keepWidth(name, d.to)
      }}
      onPointerUp={end}
      onLostPointerCapture={end}
      onDoubleClick={() => {
        keepWidth(name, null)
        store(name, null)
      }}
      onKeyDown={(e) => {
        const step = e.key === "ArrowRight" ? 24 : e.key === "ArrowLeft" ? -24 : 0
        if (!step) return
        e.preventDefault()
        keepWidth(name, part().getBoundingClientRect().width + step * (side === "right" ? 1 : -1))
        const now = part().getBoundingClientRect().width
        keepWidth(name, now)
        store(name, now)
      }}
    />
  )
}
