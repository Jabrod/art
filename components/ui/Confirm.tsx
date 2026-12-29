"use client"

import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { usePresence } from "@/lib/motion"

export interface Question {
  title: string
  body?: string
  yes: string
  onYes: () => void
}

/** Asks before something that can't be undone. */
export function Confirm({ ask, onClose }: { ask: Question | null; onClose: () => void }) {
  const { shown, leaving } = usePresence(ask)
  const no = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!ask) return
    const back = document.activeElement as HTMLElement | null
    no.current?.focus()
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener("keydown", esc, true)
    return () => {
      document.removeEventListener("keydown", esc, true)
      back?.focus?.()
    }
  }, [ask, onClose])
  if (!shown) return null
  return createPortal(
    <div data-leaving={leaving} className="fade fixed inset-0 z-[97] grid place-items-center bg-black/65 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="ask-title" className="sheet w-full max-w-sm rounded-3xl border border-[var(--line-strong)] bg-paper-2 p-6 shadow-[var(--lift-high)]">
        <h2 id="ask-title" className="text-[18px] font-semibold tracking-[-0.02em]">{shown.title}</h2>
        {shown.body && <p className="mt-2 text-[14px] leading-6 text-[var(--muted)]">{shown.body}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button ref={no} type="button" className="btn-ghost !h-10" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" onClick={() => (onClose(), shown.onYes())}>{shown.yes}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
