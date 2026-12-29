"use client"

import { useLayoutEffect, useState } from "react"
import { creditLabel } from "@/lib/app-state"

/** The biggest box of this shape that fits in an element. */
export function useFit(el: HTMLElement | null, ratio: number, pad = 0) {
  const [box, setBox] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    if (!el) return
    const measure = () => {
      const w = Math.max(0, el.clientWidth - pad * 2)
      const h = Math.max(0, el.clientHeight - pad * 2)
      const width = Math.floor(Math.min(w, h * ratio))
      setBox((b) => (b.w === width && Math.abs(b.h - width / ratio) < 0.5 ? b : { w: width, h: width / ratio }))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [el, ratio, pad])
  return box
}

export function Range({ label, value, min, max, onChange, onReset }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; onReset?: () => void }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[13px] text-ink/90">
        {label}
        <button type="button" disabled={!onReset || !value} onClick={(e) => (e.preventDefault(), onReset?.())} className="tabular-nums text-[var(--muted)] enabled:hover:text-ink" aria-label={`Reset ${label.toLowerCase()}`}>
          {value}
        </button>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="mt-1 h-7 w-full cursor-pointer touch-pan-y" />
    </label>
  )
}

/** The button that spends credits, with how many. */
export function Go({ children, cost, ...rest }: { cost?: number } & React.ComponentProps<"button">) {
  return (
    <button type="button" {...rest} className="btn-primary !h-11 w-full">
      {children}
      {cost !== undefined && <span className="font-normal opacity-75">{creditLabel(cost)}</span>}
    </button>
  )
}

export const Words = ({ value, onChange, placeholder, rows = 3, auto, onEnter }: { value: string; onChange: (v: string) => void; placeholder: string; rows?: number; /** takes the typing as soon as it is there */ auto?: boolean; onEnter?: () => void }) => (
  <textarea
    autoFocus={auto}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    onKeyDown={(e) => {
      if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return
      e.preventDefault()
      onEnter?.()
    }}
    rows={rows}
    maxLength={2000}
    placeholder={placeholder}
    aria-label={placeholder}
    className="field block max-h-40 w-full resize-none field-sizing-content py-2.5 text-[15px] leading-6 scroll-thin max-sm:text-[16px]"
  />
)
