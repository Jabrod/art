"use client"

/** The person's profile, how the studio works for them, and what it remembers about them. */
import { useEffect, useRef, useState } from "react"
import { Brain, ExternalLink, LogOut, SlidersHorizontal, Trash2, UserRound } from "lucide-react"
import { SIGN_OUT, useApp, type SettingsPart } from "@/lib/app-state"
import { CHAT_MODEL_KEY, isPaid } from "@/lib/maker"
import { usePresence } from "@/lib/motion"
import { useSettings } from "@/lib/settings"
import { isWinter } from "@/lib/winter"
import { store, type Memory } from "@/lib/store"
import { Close } from "@/components/ui/Close"
import { Select } from "@/components/ui/Select"

const PARTS: { id: SettingsPart; label: string; icon: typeof Brain }[] = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "studio", label: "Studio", icon: SlidersHorizontal },
  { id: "memory", label: "Memory", icon: Brain },
]

export function SettingsDialog() {
  const part = useApp((s) => s.settings)
  const { openSettings } = useApp.getState()
  const remembers = useApp((s) => s.models?.features?.includes("memory"))
  const { shown, leaving } = usePresence(part)
  const box = useRef<HTMLDivElement>(null)
  const open = part !== null

  useEffect(() => {
    if (!open) return
    const back = document.activeElement as HTMLElement | null
    setTimeout(() => box.current?.querySelector<HTMLElement>("[aria-current=true]")?.focus(), 30)
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation()
        openSettings(null)
      }
      if (e.key !== "Tab" || !box.current) return
      const all = [...box.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input, select, textarea")]
      if (document.activeElement === (e.shiftKey ? all[0] : all[all.length - 1])) {
        e.preventDefault()
        ;(e.shiftKey ? all[all.length - 1] : all[0]).focus()
      }
    }
    document.addEventListener("keydown", key, true)
    return () => {
      document.removeEventListener("keydown", key, true)
      back?.focus?.()
    }
  }, [open, openSettings])

  if (!shown) return null
  const parts = PARTS.filter((p) => p.id !== "memory" || remembers)
  return (
    <div data-leaving={leaving} className="fade fixed inset-0 z-[95] grid place-items-center bg-black/65 p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && openSettings(null)}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="settings-title" className="sheet relative flex h-[min(620px,100%)] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border border-[var(--line-strong)] bg-paper shadow-[var(--lift)]">
        <Close label="Close settings" className="!absolute right-4 top-4 z-10" onClick={() => openSettings(null)} />
        <h2 id="settings-title" className="font-display px-5 pb-4 pt-5 text-3xl sm:px-7 sm:pt-7 sm:text-4xl">Settings</h2>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav aria-label="Settings" className="flex shrink-0 gap-1 px-3 pb-3 sm:w-48 sm:flex-col sm:px-4">
            {parts.map((p) => (
              <button key={p.id} type="button" aria-current={shown === p.id} onClick={() => openSettings(p.id)} className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-[14.5px] transition-colors ${shown === p.id ? "bg-ink/[0.12] font-medium text-ink" : "text-ink/75 hover:bg-ink/[0.07] hover:text-ink"}`}>
                <p.icon className="size-4 shrink-0 max-sm:hidden" /> {p.label}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-7 scroll-thin sm:pl-3 sm:pr-7">
            {shown === "profile" ? <Profile /> : shown === "studio" ? <Studio /> : <MemoryPart />}
          </div>
        </div>
      </div>
    </div>
  )
}

const ROW = "flex min-h-14 items-center gap-4 border-b border-[var(--line)] py-2.5 text-[15px]"

function Profile() {
  const me = useApp((s) => s.me)
  const { openPlans, openSettings } = useApp.getState()
  const c = me?.credits
  return (
    <>
      <div className="flex items-center gap-4 pb-5">
        <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full bg-sky text-2xl font-semibold uppercase text-on">{(me?.user?.name ?? "?").slice(0, 1)}</span>
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold">{me?.user?.name}</p>
          <p className="truncate text-[14px] text-[var(--muted)]">{me?.user?.email}</p>
        </div>
      </div>
      {c && (
        <div className={ROW}>
          <span className="mr-auto">Plan</span>
          <span className="text-[var(--muted)]">{c.plan ?? (isPaid(c) ? "Paid" : "Free")}, {c.left} credits left</span>
          <button type="button" className="btn-ghost !h-9" onClick={() => (openSettings(null), openPlans())}>{isPaid(c) ? "Your plan" : "See plans"}</button>
        </div>
      )}
      {store.mode === "remote" && (
        <>
          <div className={ROW}>
            <span className="mr-auto">Jabrod account</span>
            <a href="https://jabrod.com/account" target="_blank" rel="noopener" className="btn-ghost !h-9">Manage <ExternalLink className="size-3.5" /></a>
          </div>
          <a href={SIGN_OUT} className="btn-ghost mt-5"><LogOut className="size-4" /> Log out</a>
        </>
      )}
    </>
  )
}

function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <div className={ROW}>
      <span className="mr-auto">{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors ${on ? "bg-blue" : "bg-ink/20"}`}>
        <span className={`block size-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
      </button>
    </div>
  )
}

function Studio() {
  const models = useApp((s) => s.models?.chat) ?? []
  const { snow, still, set } = useSettings()
  const [model, setModel] = useState(() => {
    try {
      return localStorage.getItem(CHAT_MODEL_KEY) ?? ""
    } catch {
      return ""
    }
  })
  const now = models.find((m) => m.id === model) ?? models.find((m) => m.default) ?? models[0]
  return (
    <>
      {now && (
        <div className={ROW}>
          <span className="mr-auto">Model for new chats</span>
          <Select
            label="Model for new chats"
            value={now.id}
            options={models.map((m) => ({ value: m.id, label: m.label }))}
            onChange={(id) => {
              setModel(id)
              try {
                localStorage.setItem(CHAT_MODEL_KEY, id)
              } catch {}
            }}
          />
        </div>
      )}
      <Switch label="Less motion" on={still} onChange={(on) => set({ still: on })} />
      {isWinter(new Date()) && <Switch label="Snow" on={snow} onChange={(on) => set({ snow: on })} />}
    </>
  )
}

const ABOUT_MAX = 3_000

function MemoryPart() {
  const toast = useApp((s) => s.toast)
  const [memory, setMemory] = useState<Memory | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [about, setAbout] = useState("")
  const [busy, setBusy] = useState(false)
  const load = () => {
    setError(null)
    store.memory().then(
      (m) => {
        setMemory(m)
        setAbout(m.about)
      },
      (e) => setError(e instanceof Error ? e.message : "That couldn't be loaded."),
    )
  }
  useEffect(load, [])

  const change = async (c: Parameters<typeof store.changeMemory>[0], done?: string) => {
    setBusy(true)
    try {
      setMemory(await store.changeMemory(c))
      if (done) toast(done, "ok")
    } catch (e) {
      toast(e instanceof Error ? e.message : "That couldn't be saved.", "error")
      // part of it may have gone through
      store.memory().then(setMemory, () => undefined)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <p className="py-2 text-[15px]">{error} <button type="button" className="font-medium text-blue" onClick={load}>Try again</button></p>
  if (!memory) return <div className="skeleton h-40 rounded-2xl" role="status" aria-label="Loading what the studio remembers" />
  return (
    <>
      <Switch label="Remember things about me" on={memory.active} disabled={busy} onChange={(active) => change({ active })} />
      <form
        className="border-b border-[var(--line)] py-4"
        onSubmit={(e) => {
          e.preventDefault()
          change({ about }, "Saved.")
        }}
      >
        <label htmlFor="about-you" className="text-[15px]">About you</label>
        <textarea id="about-you" value={about} maxLength={ABOUT_MAX} onChange={(e) => setAbout(e.target.value)} placeholder="Your work, your brand, how you like things done" className="field mt-2.5 block min-h-28 w-full resize-y py-2.5 text-[15px] leading-6 scroll-thin" />
        <div className="mt-2.5 flex justify-end">
          <button type="submit" className="btn-primary !h-9" disabled={busy || about.trim() === memory.about.trim()}>Save</button>
        </div>
      </form>
      <div className="flex min-h-12 items-center justify-between pt-3">
        <h3 className="text-[15px]">Remembered from your chats</h3>
        {memory.notes.length > 0 && (
          <button type="button" className="rounded-md px-2 py-1 text-[13.5px] text-act transition-colors hover:bg-act/15" disabled={busy} onClick={() => confirm("Delete everything remembered from your chats?") && change({ forget: "all" })}>Delete all</button>
        )}
      </div>
      {memory.notes.length ? (
        <ul>
          {memory.notes.map((n) => (
            <li key={n.id} className="flex items-center gap-3 border-t border-[var(--line)] py-1.5 text-[14.5px] leading-6">
              <span className="min-w-0 flex-1 break-words">{n.text}</span>
              <button type="button" className="icon-btn shrink-0" disabled={busy} aria-label={`Delete: ${n.text}`} title="Delete" onClick={() => change({ forget: [n.id] })}><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14.5px] text-[var(--muted)]">Nothing yet</p>
      )}
    </>
  )
}
