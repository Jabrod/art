"use client"

/** Picks a model for a kind: every one the API lists, with its maker and its price in credits. */
import { useEffect, useRef, useState } from "react"
import { Check, ChevronDown } from "lucide-react"
import type { StudioKind } from "@/lib/kinds"
import type { Models } from "@/lib/store"

export interface ModelRow {
  id: string
  label: string
  vendor: string
  price: string
}

const n = (x: number) => String(Math.round(x * 10) / 10)

/** The rows of a kind, from the API's list. */
export function modelRows(models: Models | null, kind: StudioKind): ModelRow[] {
  if (!models) return []
  if (kind === "chat") return models.chat.map((m) => ({ id: m.id, label: m.label, vendor: m.vendor, price: "" }))
  if (kind === "image") return models.image.map((m) => ({ id: m.id, label: m.label, vendor: m.vendor, price: `${n(m.credits)} cr` }))
  if (kind === "video") return models.video.map((m) => ({ id: m.id, label: m.label, vendor: m.vendor, price: `${n(Math.min(...Object.values(m.creditsPerSecond)))} cr/s` }))
  return models.voice.map((m) => ({ id: m.id, label: m.label, vendor: m.vendor ?? "", price: `${n(m.creditsPer1k)} cr/1k letters` }))
}

export function ModelPicker({ kind, models, value, onChange }: { kind: StudioKind; models: Models | null; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [below, setBelow] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const rows = modelRows(models, kind)
  const current = rows.find((r) => r.id === value)

  useEffect(() => {
    if (!open) return
    const items = () => Array.from(box.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])
    ;(items().find((x) => x.getAttribute("aria-checked") === "true") ?? items()[0])?.focus()
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => {
      const list = items()
      const at = list.indexOf(document.activeElement as HTMLElement)
      if (e.key === "Escape") {
        e.stopPropagation()
        setOpen(false)
        button.current?.focus()
      } else if (e.key === "Tab") setOpen(false)
      else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        e.preventDefault()
        const to = e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : (at + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length
        list[to]?.focus()
      }
    }
    document.addEventListener("mousedown", away)
    document.addEventListener("keydown", key, true)
    return () => {
      document.removeEventListener("mousedown", away)
      document.removeEventListener("keydown", key, true)
    }
  }, [open])

  if (!current) return null
  return (
    <div ref={box} className="relative min-w-0" data-kind={kind}>
      <button
        ref={button}
        type="button"
        className="chip-on max-w-full"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Model: ${current.label}`}
        onClick={() => {
          const top = button.current?.getBoundingClientRect().top ?? 0
          setBelow(top < window.innerHeight / 2)
          setOpen((o) => !o)
        }}
      >
        <span className="truncate">{current.label}</span>
        <ChevronDown className="size-3.5 shrink-0" />
      </button>
      {open && (
        <div role="menu" aria-label="Model" className={`rise absolute left-0 z-50 max-h-[min(380px,46vh)] w-[min(330px,calc(100vw-48px))] overflow-y-auto rounded-2xl border border-[var(--line-strong)] bg-paper-2 p-1.5 shadow-[var(--lift-high)] scroll-thin ${below ? "top-full mt-2" : "bottom-full mb-2"}`}>
          {rows.map((r) => (
            <button
              key={r.id}
              type="button"
              role="menuitemradio"
              aria-checked={r.id === value}
              onClick={() => {
                onChange(r.id)
                setOpen(false)
                button.current?.focus()
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${r.id === value ? "bg-(--kind) text-on" : "text-ink hover:bg-ink/10"}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">{r.label}</span>
                {r.vendor && <span className={`block truncate text-[12px] ${r.id === value ? "text-on" : "text-[var(--faint)]"}`}>{r.vendor}</span>}
              </span>
              {r.price && <span className={`shrink-0 text-[12px] ${r.id === value ? "text-on" : "text-[var(--faint)]"}`}>{r.price}</span>}
              {r.id === value && <Check className="size-4 shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
