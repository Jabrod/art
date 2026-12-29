"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { usePresence } from "@/lib/motion"

/** A button with a small panel. It opens to the side that has room, and closes on Escape or a press elsewhere. */
export function Popover({ button, label, className = "", panel = "w-64", align = "left", children, disabled }: { button: React.ReactNode; label: string; className?: string; panel?: string; align?: "left" | "right"; disabled?: boolean; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [below, setBelow] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const { shown, leaving } = usePresence(open)
  const sheet = useRef<HTMLDivElement>(null)

  // moved over when it would run off a narrow screen
  useLayoutEffect(() => {
    const el = sheet.current
    if (!shown || !el || !box.current) return
    el.style.marginInline = ""
    const at = box.current.getBoundingClientRect()
    const left = align === "right" ? at.right - el.offsetWidth : at.left
    const by = Math.max(12, Math.min(left, window.innerWidth - el.offsetWidth - 12)) - left
    if (align === "right") el.style.marginRight = `${-by}px`
    else el.style.marginLeft = `${by}px`
  }, [shown, align])

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", esc, true)
    return () => {
      document.removeEventListener("pointerdown", away)
      document.removeEventListener("keydown", esc, true)
    }
  }, [open])

  return (
    <div ref={box} className="relative">
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        className={className}
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          const r = trigger.current!.getBoundingClientRect()
          setBelow(window.innerHeight - r.bottom > Math.min(320, r.top))
          setOpen((o) => !o)
        }}
      >
        {button}
      </button>
      {shown && (
        <div ref={sheet} role="dialog" aria-label={label} data-leaving={leaving} className={`menu pop absolute z-50 max-w-[calc(100vw-32px)] ${panel} ${below ? "top-full mt-2" : "bottom-full mb-2"} ${align === "right" ? "right-0" : "left-0"}`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}
