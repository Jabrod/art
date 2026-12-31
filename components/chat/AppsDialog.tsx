"use client"

/** Connected apps: the person's own, the ones ready to connect, and any other by its address. */
import { useEffect, useRef, useState } from "react"
import { Blocks, Loader2, Plus, Trash2 } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { useApps } from "@/lib/apps"
import { usePresence } from "@/lib/motion"
import { store, type ConnectedApp } from "@/lib/store"
import { Close } from "@/components/ui/Close"

const can = (a: ConnectedApp) => (a.makes ? "Makes designs, saves changes with your yes" : [a.reads && `Looks up ${a.reads}`, a.writes && `changes ${a.writes} with your yes`].filter(Boolean).join(", "))

export function AppsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shown, leaving } = usePresence(open)
  const { apps, offers, off, load, toggle } = useApps()
  const toast = useApp((s) => s.toast)
  const [busy, setBusy] = useState<string | null>(null)
  const [own, setOwn] = useState<{ name: string; url: string; key: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const refresh = () => load().then(() => setFailed(false), () => setFailed(true))
    refresh()
    setOwn(null)
    const back = document.activeElement as HTMLElement | null
    setTimeout(() => box.current?.querySelector<HTMLElement>("button")?.focus(), 30)
    // back from an app's own sign-in, in the other tab
    window.addEventListener("focus", refresh)
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation()
        onClose()
      }
      if (e.key !== "Tab" || !box.current) return
      const all = [...box.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input")]
      if (document.activeElement === (e.shiftKey ? all[0] : all[all.length - 1])) {
        e.preventDefault()
        ;(e.shiftKey ? all[all.length - 1] : all[0]).focus()
      }
    }
    document.addEventListener("keydown", key, true)
    return () => {
      window.removeEventListener("focus", refresh)
      document.removeEventListener("keydown", key, true)
      back?.focus?.()
    }
  }, [open, load, onClose])

  if (!shown) return null

  const connect = async (app: { name?: string; url: string; key?: string }) => {
    setBusy(app.url)
    // opened now, while the click still allows it
    const tab = app.key ? null : window.open("", "_blank")
    try {
      const { signIn } = await store.connectApp({ ...app, back: window.location.origin })
      if (signIn && tab) {
        tab.opener = null
        tab.location.href = signIn
      } else tab?.close()
      if (signIn && !tab) toast("Your browser blocked the sign-in tab. Allow it, then connect again.", "error")
      if (!signIn) toast(`${app.name || "The app"} is connected.`, "ok")
      setOwn(null)
      await load()
    } catch (e) {
      tab?.close()
      toast(e instanceof Error ? e.message : "That app couldn't be connected.", "error")
    } finally {
      setBusy(null)
    }
  }
  const ready = offers.filter((o) => !apps?.some((a) => a.url === o.url && !a.signIn))

  return (
    <div data-leaving={leaving} className="fade fixed inset-0 z-[95] grid place-items-center bg-black/65 p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="apps-title" className="sheet relative flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-[28px] border border-[var(--line-strong)] bg-paper shadow-[var(--lift)]">
        <Close label="Close apps" className="!absolute right-4 top-4" onClick={onClose} />
        <h2 id="apps-title" className="font-display px-5 pb-4 pt-5 text-3xl sm:px-7 sm:pt-7 sm:text-4xl">Apps</h2>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 scroll-thin sm:px-7">
          {!apps && !failed && <div className="skeleton h-16 rounded-2xl" role="status" aria-label="Loading your apps" />}
          {failed && !apps && <p className="py-4 text-[15px]">Your apps couldn&apos;t be loaded. <button className="font-medium text-blue" onClick={() => load().then(() => setFailed(false)).catch(() => undefined)}>Try again</button></p>}
          {Boolean(apps?.length) && (
            <section aria-label="Connected" className="mb-6">
              <h3 className="label mb-2">Connected</h3>
              <ul className="grid gap-2">
                {apps!.map((a) => {
                  const on = !off.includes(a.id) && !a.signIn
                  return (
                    <li key={a.id} className="flex items-center gap-3 rounded-2xl bg-paper-2 p-3 shadow-[inset_0_0_0_1px_var(--line)]">
                      <Mark name={a.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{a.name}</span>
                        <span className="block text-[13px] text-[var(--muted)]">{a.signIn ? "Signed out" : can(a)}</span>
                      </span>
                      {a.signIn ? (
                        <button type="button" className="btn-primary !h-9" disabled={busy !== null} onClick={() => connect(a)}>Sign in</button>
                      ) : (
                        <button type="button" role="switch" aria-checked={on} aria-label={`Use ${a.name}`} onClick={() => toggle(a.id)} className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors ${on ? "bg-blue" : "bg-ink/20"}`}>
                          <span className={`block size-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Disconnect ${a.name}`}
                        title="Disconnect"
                        onClick={async () => {
                          if (!confirm(`Disconnect ${a.name}?`)) return
                          await store.disconnectApp(a.id).then(load).catch((e) => toast(e instanceof Error ? e.message : "It couldn't be disconnected.", "error"))
                        }}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          {ready.length > 0 && (
            <section aria-label="Ready to connect" className="mb-6">
              <h3 className="label mb-2">Ready to connect</h3>
              <ul className="grid gap-2 sm:grid-cols-2">
                {ready.map((o) => (
                  <li key={o.url}>
                    <button type="button" disabled={busy !== null} onClick={() => connect(o)} className="flex h-full w-full items-center gap-3 rounded-2xl bg-paper-2 p-3 text-left shadow-[inset_0_0_0_1px_var(--line)] transition-[background-color,transform] hover:bg-paper-3 active:scale-[0.985] disabled:opacity-60">
                      <Mark name={o.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold">{o.name}</span>
                        <span className="block text-[13px] text-[var(--muted)]">{o.line}</span>
                      </span>
                      {busy === o.url ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4 text-blue" />}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {apps &&
            (own ? (
              <form
                className="grid gap-2 rounded-2xl bg-paper-2 p-4 shadow-[inset_0_0_0_1px_var(--line)]"
                onSubmit={(e) => {
                  e.preventDefault()
                  connect({ name: own.name.trim() || undefined, url: own.url.trim(), key: own.key.trim() || undefined })
                }}
              >
                <input autoFocus required type="url" pattern="https://.*" title="An address that starts with https://" value={own.url} onChange={(e) => setOwn({ ...own, url: e.target.value })} placeholder="MCP address, https://" aria-label="MCP address" className="field h-11 text-[15px]" />
                <input maxLength={60} value={own.name} onChange={(e) => setOwn({ ...own, name: e.target.value })} placeholder="Name" aria-label="Name" className="field h-11 text-[15px]" />
                <input type="password" autoComplete="off" value={own.key} onChange={(e) => setOwn({ ...own, key: e.target.value })} placeholder="Key, if it needs one" aria-label="Key, if it needs one" className="field h-11 text-[15px]" />
                <div className="mt-1 flex justify-end gap-2">
                  <button type="button" className="btn-ghost" onClick={() => setOwn(null)}>Cancel</button>
                  <button type="submit" className="btn-primary" disabled={busy !== null}>{busy === own.url.trim() && <Loader2 className="size-4 animate-spin" />} Connect</button>
                </div>
              </form>
            ) : (
              <button type="button" className="btn-ghost" onClick={() => setOwn({ name: "", url: "", key: "" })}>
                <Plus className="size-4" /> Another app
              </button>
            ))}
        </div>
      </div>
    </div>
  )
}

function Mark({ name }: { name: string }) {
  return <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue/15 text-[17px] font-semibold text-blue">{name[0]?.toUpperCase() ?? <Blocks className="size-5" />}</span>
}
