"use client"

/** The top of the panel beside a chat: its tabs, and the look every tab's own row of tools shares. */
import { useEffect, useRef, useState } from "react"
import { AppWindow, Check, Copy, Ellipsis, FileText, FolderCode, Globe, List, Loader2, PanelRight, Plus, Presentation, Shapes, SquareDashedMousePointer, SquareTerminal, Table2, Undo2, X } from "lucide-react"
import type { ArtifactView } from "@/lib/artifacts"
import { usePresence } from "@/lib/motion"

/** the top row of the chat, its panel and its overview, level with the sidebar's */
export const TOP = "flex h-13 shrink-0 items-center gap-1 border-b border-[var(--line)] px-2.5"
export const TOOLBAR = "@container relative z-[2] flex h-11 shrink-0 items-center gap-0.5 border-b border-[var(--line)] px-2.5"
export const PILL = "relative mx-1.5 flex h-8 min-w-0 flex-1 items-center rounded-full border border-[var(--line)] bg-paper text-[13px] text-ink"

export const VIEW_ICON: Record<ArtifactView, typeof AppWindow> = { html: AppWindow, react: AppWindow, svg: Shapes, script: SquareTerminal, python: SquareTerminal, markdown: FileText, table: Table2, slides: Presentation, project: FolderCode }

export interface PanelTab {
  id: string
  title: string
  /** what the assistant made; none = a page of the browser */
  view?: ArtifactView
  busy?: boolean
}

export function Tabs({ tabs, at, onOpen, onCloseTab, onNew }: { tabs: PanelTab[]; at: string; onOpen: (id: string) => void; onCloseTab: (id: string) => void; onNew?: () => void }) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    row.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [at, tabs.length])
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <div
        ref={row}
        role="tablist"
        aria-label="Open"
        className="flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]"
        onKeyDown={(e) => {
          const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
          if (!by) return
          e.preventDefault()
          const next = tabs[(tabs.findIndex((t) => t.id === at) + by + tabs.length) % tabs.length]
          onOpen(next.id)
          requestAnimationFrame(() => row.current?.querySelector<HTMLElement>("[aria-selected=true]")?.focus())
        }}
      >
        {tabs.map((t) => {
          const Icon = t.view ? VIEW_ICON[t.view] : Globe
          const on = t.id === at
          return (
            <div key={t.id} className={`group/tab relative flex h-8 w-44 min-w-24 shrink items-center rounded-lg transition-colors ${on ? "bg-ink/[0.13] text-ink" : "text-ink/70 hover:bg-ink/[0.07] hover:text-ink"}`} onAuxClick={(e) => e.button === 1 && onCloseTab(t.id)}>
              <button type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} title={t.title} onClick={() => onOpen(t.id)} className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-lg pl-2.5 pr-8 text-left text-[13px] focus-visible:-outline-offset-2">
                {t.busy ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : <Icon className="size-3.5 shrink-0" />}
                <span className="truncate">{t.title}</span>
              </button>
              <button type="button" aria-label={`Close ${t.title}`} title="Close" onClick={() => onCloseTab(t.id)} className={`absolute right-1 grid size-6 place-items-center rounded-md transition-[opacity,background-color] hover:bg-ink/15 focus-visible:opacity-100 group-hover/tab:opacity-100 pointer-coarse:opacity-100 ${on ? "" : "opacity-0"}`}>
                <X className="size-3.5" />
              </button>
            </div>
          )
        })}
      </div>
      {onNew && (
        <button type="button" className="icon-btn shrink-0" onClick={onNew} aria-label="New browser tab" title="New browser tab">
          <Plus className="size-4" />
        </button>
      )}
    </div>
  )
}

/** Shows and hides what is beside the chat. They stay in the same corner whichever of the two is open. */
export function Toggles({ overview, panel, onOverview, onPanel, big }: { overview: boolean; panel: boolean; onOverview?: () => void; onPanel?: () => void; big?: boolean }) {
  const size = big ? "!size-10" : ""
  const icon = big ? "size-5" : "size-4"
  return (
    <>
      {onOverview && (
        <button type="button" className={`icon-btn shrink-0 ${size}`} aria-pressed={overview} onClick={onOverview} aria-label="Overview" title="Overview">
          <List className={icon} />
        </button>
      )}
      {onPanel && (
        <button type="button" className={`icon-btn shrink-0 ${size}`} aria-pressed={panel} onClick={onPanel} aria-label="Panel" title="Panel">
          <PanelRight className={icon} />
        </button>
      )}
    </>
  )
}

export function PickButton({ on, disabled, onClick }: { on: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`icon-btn shrink-0 ${on ? "!bg-blue !text-black" : ""}`} aria-pressed={on} disabled={disabled} onClick={onClick} aria-label="Select a part for your message" title="Select a part for your message">
      <SquareDashedMousePointer className="size-4" />
    </button>
  )
}

/** The rest of what can be done with the code on show. */
export function More({ code, onUndo }: { code: string; onUndo?: () => void }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const menu = usePresence(open)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      setOpen(false)
      box.current?.querySelector("button")?.focus()
    }
    // a press inside a preview only takes the focus away
    const gone = () => setOpen(false)
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", esc, true)
    window.addEventListener("blur", gone)
    return () => {
      document.removeEventListener("pointerdown", away)
      document.removeEventListener("keydown", esc, true)
      window.removeEventListener("blur", gone)
    }
  }, [open])
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" className="icon-btn" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {copied ? <Check className="size-4" /> : <Ellipsis className="size-4" />}
      </button>
      {menu.shown && (
        <div role="menu" aria-label="More" data-leaving={menu.leaving} className="menu pop absolute right-0 top-full z-50 mt-2 w-48">
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() =>
              navigator.clipboard.writeText(code).then(() => {
                setOpen(false)
                setCopied(true)
                setTimeout(() => setCopied(false), 1400)
              })
            }
          >
            <Copy className="size-4" /> Copy code
          </button>
          {onUndo && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setOpen(false)
                onUndo()
              }}
            >
              <Undo2 className="size-4" /> Undo my edits
            </button>
          )}
        </div>
      )}
    </div>
  )
}
