"use client"

import { useState } from "react"

/** The picture before an edit, slid over the one after it. */
export function Compare({ before }: { before: string }) {
  const [at, setAt] = useState(50)
  return (
    <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt="Before" draggable={false} className="absolute inset-0 h-full w-full object-fill" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${at}%` }}>
        <span className="absolute left-1/2 top-1/2 size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black/45" />
      </div>
      <span className="absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[12px] font-medium text-white">Before</span>
      <span className="absolute right-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[12px] font-medium text-white">After</span>
      <input type="range" min={0} max={100} step={0.5} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Before and after" className="absolute inset-0 h-full w-full cursor-ew-resize touch-none opacity-0" />
    </div>
  )
}
