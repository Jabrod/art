"use client"

/**
 * Picks a model for a kind: every one the API lists, with a search, its maker and its price. Below
 * the list, effort and thinking for the chosen chat model, when the API says it has them.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Brain, Check, ChevronDown, Search } from "lucide-react"
import type { StudioKind } from "@/lib/kinds"
import { usePresence } from "@/lib/motion"
import type { ChatModel, ChatOptions, Models } from "@/lib/store"
import { Close } from "./Close"
import { Segmented } from "./Segmented"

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

/** Rows whose name or maker has every word typed. */
export function findModels(rows: ModelRow[], q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((r) => words.every((w) => `${r.label} ${r.vendor}`.toLowerCase().includes(w)))
}

export const EFFORT: Record<string, string> = { none: "None", minimal: "Minimal", low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Max" }
const effortLabel = (v: string) => EFFORT[v] ?? v.charAt(0).toUpperCase() + v.slice(1)

interface Props {
  kind: StudioKind
  models: Models | null
  value: string
  onChange: (id: string) => void
  /** the chosen chat model and its settings */
  chat?: ChatModel
  options?: ChatOptions
  onOptions?: (change: ChatOptions) => void
}

export function ModelPicker({ kind, models, value, onChange, chat, options, onOptions }: Props) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState({ below: false, height: 420 })
  const menu = usePresence(open, 160)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const listId = useId()
  const rows = useMemo(() => modelRows(models, kind), [models, kind])
  const found = useMemo(() => findModels(rows, q), [rows, q])
  const current = rows.find((r) => r.id === value)
  const tuned = Boolean(chat && (chat.efforts?.length || chat.thinking))

  const show = () => {
    const r = button.current!.getBoundingClientRect()
    const above = r.top - 16
    const under = window.innerHeight - r.bottom - 16
    setPlace({ below: under > above, height: Math.min(460, Math.max(under, above)) })
    setQ("")
    setActive(Math.max(0, rows.findIndex((x) => x.id === value)))
    setOpen(true)
  }
  const hide = (back = true) => {
    setOpen(false)
    if (back) button.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    // on a touch screen this would bring the keyboard up over the list
    if (!window.matchMedia("(pointer: coarse)").matches) search.current?.focus()
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener("pointerdown", away)
    return () => document.removeEventListener("pointerdown", away)
  }, [open])
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-at="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [open, active, q])

  const pick = (id: string) => {
    onChange(id)
    // a model with settings leaves them within reach
    const m = kind === "chat" ? models?.chat.find((x) => x.id === id) : undefined
    if (id === value || !(m?.efforts?.length || m?.thinking)) hide()
  }

  if (!current) return null
  return (
    <div
      ref={box}
      className="relative min-w-0"
      onKeyDown={(e) => {
        if (!open) return
        if (e.key === "Escape") {
          e.stopPropagation()
          hide()
        } else if (e.target === search.current && ["ArrowDown", "ArrowUp"].includes(e.key) && found.length) {
          e.preventDefault()
          setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length)
        } else if (e.target === search.current && e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault()
          if (found[active]) pick(found[active].id)
        }
      }}
      onBlur={(e) => open && e.relatedTarget && !box.current?.contains(e.relatedTarget as Node) && setOpen(false)}
    >
      <button ref={button} type="button" className="chip max-w-full" aria-haspopup="dialog" aria-expanded={open} aria-label={`Model: ${current.label}${options?.effort ? `, ${effortLabel(options.effort)} effort` : ""}`} onClick={() => (open ? hide() : show())}>
        <span className="truncate">{current.label}</span>
        {options?.effort && <span className="shrink-0 text-blue">{effortLabel(options.effort)}</span>}
        {options?.thinking && <Brain className="size-3.5 shrink-0 text-blue" aria-hidden />}
        <ChevronDown className={`size-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {menu.shown && (
        <div
          role="dialog"
          aria-label="Model"
          data-leaving={menu.leaving}
          className={`menu pop absolute left-0 z-50 flex w-[min(340px,calc(100vw-48px))] flex-col !p-0 ${place.below ? "top-full mt-2 origin-top-left" : "bottom-full mb-2 origin-bottom-left"}`}
          style={{ maxHeight: place.height }}
        >
          <label className="flex h-12 shrink-0 items-center gap-2.5 border-b border-[var(--line)] px-4">
            <Search className="size-4 shrink-0 text-[var(--faint)]" aria-hidden />
            <input
              ref={search}
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setActive(0)
              }}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={found[active] ? `${listId}-${active}` : undefined}
              aria-label="Search models"
              placeholder="Search models"
              autoComplete="off"
              spellCheck={false}
              className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-[var(--faint)]"
            />
            {q && (
              <Close
                small
                label="Clear search"
                className="-mr-1"
                onClick={() => {
                  setQ("")
                  setActive(0)
                  search.current?.focus()
                }}
              />
            )}
          </label>
          <div ref={list} id={listId} role="listbox" aria-label="Models" className="min-h-0 flex-1 overflow-y-auto p-1.5 scroll-thin">
            {found.length === 0 && <p className="px-3 py-6 text-center text-[13.5px] text-[var(--muted)]">No model called that</p>}
            {found.map((r, i) => {
              const on = r.id === value
              return (
                <div key={r.id}>
                  {r.vendor && r.vendor !== found[i - 1]?.vendor && <p className="label px-3 pb-1 pt-2.5">{r.vendor}</p>}
                  <div
                    id={`${listId}-${i}`}
                    data-at={i}
                    role="option"
                    aria-selected={on}
                    onPointerMove={() => active !== i && setActive(i)}
                    onClick={() => pick(r.id)}
                    className={`flex h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-[14px] transition-colors duration-100 ${i === active ? "bg-ink/[0.09]" : ""} ${on ? "font-medium text-ink" : "text-ink/85"}`}
                  >
                    <span className="min-w-0 flex-1 truncate">{r.label}</span>
                    {r.price && <span className="shrink-0 text-[12px] text-[var(--faint)]">{r.price}</span>}
                    {on && <Check className="size-4 shrink-0 text-blue" />}
                  </div>
                </div>
              )
            })}
          </div>
          {tuned && (
            <div className="shrink-0 space-y-2.5 border-t border-[var(--line)] p-3">
              {Boolean(chat?.efforts?.length) && options?.thinking !== false && (
                <div>
                  <p className="label pb-1.5 pl-1">Effort</p>
                  <Segmented small label="Effort" value={options?.effort ?? ""} onChange={(effort) => onOptions?.({ effort })} items={(chat?.efforts ?? []).map((v) => ({ value: v, label: effortLabel(v) }))} />
                </div>
              )}
              {chat?.thinking === "always" && (
                <p className="flex h-9 items-center justify-between px-1 text-[13.5px] text-ink/90">
                  <span className="flex items-center gap-2">
                    <Brain className="size-4" aria-hidden /> Thinking
                  </span>
                  <span className="text-[var(--muted)]">Always on</span>
                </p>
              )}
              {options?.thinking !== undefined && (
                <button type="button" role="switch" aria-checked={options.thinking} onClick={() => onOptions?.({ thinking: !options.thinking })} className="flex h-9 w-full items-center justify-between rounded-xl px-1 text-[13.5px] text-ink/90">
                  <span className="flex items-center gap-2">
                    <Brain className="size-4" /> Thinking
                  </span>
                  <span aria-hidden className={`h-5 w-9 rounded-full p-0.5 transition-colors ${options.thinking ? "bg-blue" : "bg-ink/25"}`}>
                    <span className={`block size-4 rounded-full bg-paper transition-transform ${options.thinking ? "translate-x-4" : ""}`} />
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
