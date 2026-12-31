"use client"

/** Whether connected apps ask before they change something: for all that are on, or for each. */
import { useState } from "react"
import { Check, ChevronDown, Hand, Zap } from "lucide-react"
import { useApps } from "@/lib/apps"
import type { ConnectedApp } from "@/lib/store"
import { AppMark } from "@/components/ui/AppMark"
import { useMenu } from "./PanelBar"

const MODES = [
  { go: false, icon: Hand, name: "Ask first", line: "Before every change" },
  { go: true, icon: Zap, name: "Go ahead", line: "Only deleting asks" },
]

export function AskMode({ apps, small }: { apps: ConnectedApp[]; /** little room: asking first is an icon */ small?: boolean }) {
  const { go, setGo } = useApps()
  const [open, setOpen] = useState(false)
  const { box, menu } = useMenu(open, setOpen)
  const free = apps.filter((a) => go.includes(a.id))
  if (!apps.length) return null
  const all = free.length === apps.length
  return (
    <div ref={box} className="relative">
      <button type="button" className={`chip ${free.length ? "!bg-act/15 !text-act" : ""}`} aria-haspopup="menu" aria-expanded={open} aria-label={`Changes in your apps: ${free.length ? "go ahead" : "ask first"}`} title={free.length ? "Go ahead" : "Ask first"} onClick={() => setOpen((o) => !o)}>
        {free.length ? <Zap className="size-3.5" /> : <Hand className="size-3.5" />}
        {free.length ? (all ? "Go ahead" : `Go ahead: ${free.map((a) => a.name).join(", ")}`) : small ? null : "Ask first"}
        {(!small || free.length > 0) && <ChevronDown className={`size-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />}
      </button>
      {menu.shown && (
        <div role="menu" aria-label="Changes in your apps" data-leaving={menu.leaving} className="menu pop absolute bottom-full left-0 z-50 mb-2 w-64">
          {MODES.map((m) => {
            const on = m.go ? all : !free.length
            return (
              <button
                key={m.name}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                className="menu-item !py-2.5"
                onClick={() => {
                  setGo(apps.map((a) => a.id), m.go)
                  setOpen(false)
                }}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${m.go ? "bg-act/15 text-act" : "bg-blue/15 text-blue"}`}><m.icon className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-medium text-ink">{m.name}</span>
                  <span className="block text-[12.5px] text-[var(--muted)]">{m.line}</span>
                </span>
                {on && <Check className="size-4 shrink-0 text-blue" />}
              </button>
            )
          })}
          {apps.length > 1 && (
            <div className="mt-1.5 border-t border-[var(--line)] pt-1.5">
              {apps.map((a) => {
                const on = go.includes(a.id)
                return (
                  <button key={a.id} type="button" role="menuitemcheckbox" aria-checked={on} aria-label={`${a.name}: go ahead`} className="menu-item" onClick={() => setGo([a.id], !on)}>
                    <AppMark name={a.name} url={a.url} className="size-6 rounded-md text-[12px]" />
                    <span className="min-w-0 flex-1 truncate">{a.name}</span>
                    <span className={`shrink-0 text-[12.5px] ${on ? "text-act" : "text-[var(--faint)]"}`}>{on ? "Go ahead" : "Ask first"}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
