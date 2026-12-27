"use client"

/** The person, at the foot of the sidebar: opens their profile, settings and the way out. */
import { useEffect, useRef, useState } from "react"
import { Brain, ChevronsUpDown, LogOut, SlidersHorizontal, UserRound } from "lucide-react"
import { SIGN_OUT, useApp, type SettingsPart } from "@/lib/app-state"
import { usePresence } from "@/lib/motion"
import { store } from "@/lib/store"

export function UserMenu({ rail }: { /** only the picture, on the narrow sidebar */ rail?: boolean }) {
  const me = useApp((s) => s.me)
  const remembers = useApp((s) => s.models?.features?.includes("memory"))
  const [open, setOpen] = useState(false)
  const menu = usePresence(open)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    box.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus()
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const gone = () => setOpen(false)
    document.addEventListener("pointerdown", away)
    window.addEventListener("blur", gone)
    return () => {
      document.removeEventListener("pointerdown", away)
      window.removeEventListener("blur", gone)
    }
  }, [open])

  const keys = (e: React.KeyboardEvent) => {
    if (!open) return
    if (e.key === "Escape") {
      e.stopPropagation()
      setOpen(false)
      box.current?.querySelector("button")?.focus()
    }
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    const all = [...box.current!.querySelectorAll<HTMLElement>("[role=menuitem]")]
    all[(all.indexOf(document.activeElement as HTMLElement) + by + all.length) % all.length].focus()
  }
  const item = (part: SettingsPart, label: string, Icon: typeof Brain) => (
    <button
      type="button"
      role="menuitem"
      className="menu-item"
      onClick={() => {
        setOpen(false)
        box.current?.querySelector("button")?.focus()
        useApp.getState().openSettings(part)
      }}
    >
      <Icon className="size-4" /> {label}
    </button>
  )

  const name = me?.user?.name ?? ""
  return (
    <div ref={box} className="relative" onKeyDown={keys}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={rail ? `Your account: ${name}` : undefined} title={rail ? name : undefined} onClick={() => setOpen((o) => !o)} className={rail ? "grid size-9 place-items-center rounded-full" : "flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-ink/[0.08] aria-expanded:bg-ink/[0.08]"}>
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-sky text-[13px] font-semibold uppercase text-on">{(name || "?").slice(0, 1)}</span>
        {!rail && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] text-ink">{name}</span>
              <span className="block truncate text-[12px] text-[var(--faint)]">{me?.user?.email}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-[var(--faint)]" />
          </>
        )}
      </button>
      {menu.shown && (
        <div role="menu" aria-label="Your account" data-leaving={menu.leaving} className={`menu pop absolute bottom-full z-50 mb-2 ${rail ? "left-0 w-52" : "inset-x-0"}`}>
          {item("profile", "Profile", UserRound)}
          {item("studio", "Settings", SlidersHorizontal)}
          {remembers && item("memory", "Memory", Brain)}
          {store.mode === "remote" && (
            <a role="menuitem" href={SIGN_OUT} className="menu-item"><LogOut className="size-4" /> Log out</a>
          )}
        </div>
      )}
    </div>
  )
}
