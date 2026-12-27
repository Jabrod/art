"use client"

import { useLayoutEffect, useRef, useState } from "react"
import type { LucideIcon } from "lucide-react"

export interface Segment<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

/** A row of choices with a marker that slides to the one that's on. */
export function Segmented<T extends string>({ value, onChange, items, label, small, bare, className = "" }: { value: T; onChange: (v: T) => void; items: Segment<T>[]; label: string; small?: boolean; /** no ground of its own */ bare?: boolean; className?: string }) {
  const row = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ x: number; w: number } | null>(null)
  const names = items.map((i) => i.label).join()

  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const measure = () => {
      const on = el.querySelector<HTMLElement>("[aria-pressed=true]")
      setAt((cur) => (!on ? null : cur?.x === on.offsetLeft && cur.w === on.offsetWidth ? cur : { x: on.offsetLeft, w: on.offsetWidth }))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [value, names])

  return (
    <div ref={row} role="group" aria-label={label} className={`relative inline-flex max-w-full overflow-x-auto rounded-full p-1 ${bare ? "" : "bg-paper-2 shadow-[inset_0_0_0_1px_var(--line)]"} [scrollbar-width:none] ${className}`}>
      {at && <span aria-hidden className="absolute inset-y-1 left-0 rounded-full bg-ink transition-[transform,width] duration-300" style={{ width: at.w, transform: `translateX(${at.x}px)` }} />}
      {items.map((i) => {
        const on = i.value === value
        return (
          <button
            key={i.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(i.value)}
            className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full font-medium transition-colors duration-200 focus-visible:-outline-offset-2 ${small ? "h-7 px-2.5 text-[12.5px]" : "h-9 px-3.5 text-[13.5px]"} ${on ? "text-on" : "text-ink/75 hover:text-ink"}`}
          >
            {i.icon && <i.icon className="size-4" aria-hidden />} {i.label}
          </button>
        )
      })}
    </div>
  )
}
