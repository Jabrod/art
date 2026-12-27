"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { AudioLines, Clapperboard, Image as ImageIcon, Library, LayoutGrid, LogOut, Plus, Scissors, PanelLeftClose, PanelLeftOpen, Search, Trash2, X } from "lucide-react"
import { pub, useApp } from "@/lib/app-state"
import { InstallButton } from "./InstallButton"
import { store } from "@/lib/store"
import { dropChat, loadChat } from "@/lib/kept"
import { morph, usePresence } from "@/lib/motion"
import { isPaid } from "@/lib/maker"
import { useMaking } from "@/lib/making"

const NAV: { href: string; label: string; icon: typeof ImageIcon }[] = [
  { href: "/image", label: "Images", icon: ImageIcon },
  { href: "/video", label: "Videos", icon: Clapperboard },
  { href: "/voice", label: "Voice", icon: AudioLines },
  { href: "/boards", label: "Boards", icon: LayoutGrid },
  { href: "/editor", label: "Editor", icon: Scissors },
  { href: "/library", label: "Library", icon: Library },
]

function groupByDay(chats: { updatedAt: string }[]) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return (t: string) => {
    const d = new Date(t).getTime()
    if (d >= start) return "Today"
    if (d >= start - 86400000) return "Yesterday"
    if (d >= start - 7 * 86400000) return "Previous 7 days"
    if (d >= start - 30 * 86400000) return "Previous 30 days"
    return "Older"
  }
}

/** Beside the page on computers (full or a rail), a drawer on phones. */
export function Sidebar() {
  const pathname = usePathname()
  const sidebarOpen = useApp((s) => s.sidebarOpen)
  const drawer = useApp((s) => s.drawer)
  const { setSidebar, newChat, setDrawer } = useApp.getState()
  const phone = usePresence(drawer)

  useEffect(() => setDrawer(false), [pathname, setDrawer])
  useEffect(() => {
    if (!drawer) return
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false)
    document.addEventListener("keydown", esc)
    return () => document.removeEventListener("keydown", esc)
  }, [drawer, setDrawer])

  return (
    <>
      {phone.shown && (
        <div data-leaving={phone.leaving} className="fade fixed inset-0 z-[85] flex bg-black/60 md:hidden" onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
          <Panel className="drawer w-[min(300px,86vw)]" onClose={() => setDrawer(false)} drawer />
        </div>
      )}
      {sidebarOpen ? (
        <Panel className="vt-sidebar w-[264px] max-md:hidden" onClose={() => morph(() => setSidebar(false))} />
      ) : (
        <div className="vt-sidebar flex w-14 shrink-0 flex-col items-center gap-2 bg-paper-2 py-3 max-md:hidden">
          <button onClick={() => morph(() => setSidebar(true))} className="icon-btn" aria-label="Open sidebar" title="Open sidebar">
            <PanelLeftOpen className="size-4" />
          </button>
          <Link href="/" onClick={newChat} className="grid size-9 place-items-center rounded-xl bg-ink text-on transition-transform active:scale-90" aria-label="New chat" title="New chat">
            <Plus className="size-5" />
          </Link>
          {NAV.map((n) => {
            const on = isAt(pathname, n.href)
            return (
              <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`grid size-9 place-items-center rounded-xl transition-colors ${on ? "bg-ink/[0.12] text-ink" : "text-ink/75 hover:bg-ink/10 hover:text-ink"}`} aria-label={n.label} title={n.label}>
                <n.icon className="size-[18px]" />
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}

const isAt = (pathname: string, href: string) => pathname.startsWith(href) || (href === "/boards" && pathname.startsWith("/b/"))

function Panel({ className, onClose, drawer }: { className: string; onClose: () => void; drawer?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const me = useApp((s) => s.me)
  const chats = useApp((s) => s.chats)
  const { removeChat, toast, newChat, openPlans, setDrawer } = useApp.getState()
  const [q, setQ] = useState("")
  const [searching, setSearching] = useState(false)

  const groups = useMemo(() => {
    const day = groupByDay(chats)
    const list = q ? chats.filter((c) => c.title.toLowerCase().includes(q.toLowerCase())) : chats
    const out: { label: string; items: typeof chats }[] = []
    for (const c of list) {
      const label = day(c.updatedAt)
      const g = out.find((x) => x.label === label)
      if (g) g.items.push(c)
      else out.push({ label, items: [c] })
    }
    return out
  }, [chats, q])

  const at = NAV.findIndex((n) => isAt(pathname, n.href))
  const credits = me?.credits
  const left = credits && credits.limit > 0 ? Math.max(0, Math.min(100, (credits.left / credits.limit) * 100)) : 0
  const paid = isPaid(credits)

  return (
    <aside className={`flex shrink-0 flex-col bg-paper-2 ${className}`}>
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <Link href="/" className="flex items-center gap-1.5" aria-label="Jabrod Art Studio">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pub("/brand/jabrod-mark.png")} alt="" className="h-6 w-auto" />
          <span className="text-[17px] font-medium lowercase tracking-[-0.03em] text-ink">jabrod</span>
          <span className="text-[17px] font-medium lowercase tracking-[-0.03em] text-act">art</span>
        </Link>
        <div className="flex items-center">
          <button onClick={() => setSearching((s) => !s)} className="icon-btn" aria-label="Search chats" title="Search chats" aria-expanded={searching}>
            <Search className="size-4" />
          </button>
          <button onClick={onClose} className="icon-btn" aria-label="Close sidebar" title="Close sidebar">
            {drawer ? <X className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>
      </div>

      {searching && (
        <div className="rise px-3 pb-2">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" aria-label="Search chats" className="field h-9 w-full text-sm" />
        </div>
      )}

      <div className="px-3 pb-3 pt-1">
        <Link
          href="/"
          onClick={() => {
            newChat()
            setDrawer(false)
          }}
          className="flex h-10 w-full items-center gap-3 rounded-xl bg-ink px-3 text-[14px] font-semibold text-on transition-[background-color,transform] hover:bg-white active:scale-[0.98]"
        >
          <Plus className="size-[18px]" /> New chat
        </Link>
      </div>
      <nav className="relative mx-3 space-y-0.5" aria-label="Studio">
        {/* slides to the page you're on; rows are 40px, 2px apart */}
        <span aria-hidden className="absolute inset-x-0 top-0 h-10 rounded-xl bg-ink/[0.1] transition-[transform,opacity] duration-300" style={{ transform: `translateY(${Math.max(0, at) * 42}px)`, opacity: at < 0 ? 0 : 1 }} />
        {NAV.map((n) => {
          const on = isAt(pathname, n.href)
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`nav-item ${on ? "font-medium !text-ink" : ""}`}>
              <n.icon className="size-[18px]" /> {n.label}
            </Link>
          )
        })}
      </nav>

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-3 pb-3 scroll-thin">
        {groups.map((g) => (
          <div key={g.label} className="mb-3">
            <p className="label px-3 pb-1 pt-2">{g.label}</p>
            {g.items.map((c) => (
              <div key={c.id} className="group relative">
                <Link href={`/c/${c.id}`} onPointerEnter={() => loadChat(c.id).catch(() => undefined)} className={`block truncate rounded-xl py-2 pl-3 pr-8 text-[13.5px] transition-colors ${pathname === `/c/${c.id}` ? "bg-paper-3 font-medium text-ink" : "text-ink/85 hover:bg-ink/[0.07] hover:text-ink"}`}>
                  {c.title}
                </Link>
                <button
                  onClick={async () => {
                    if (!confirm(`Delete "${c.title}"? Its messages are deleted too.`)) return
                    try {
                      await store.deleteChat(c.id)
                      removeChat(c.id)
                      dropChat(c.id)
                      useMaking.getState().forget(c.id)
                      localStorage.removeItem(`jabrod-art:edits:${c.id}`)
                      if (pathname === `/c/${c.id}`) {
                        newChat()
                        router.push("/")
                      }
                    } catch (e) {
                      toast(e instanceof Error ? e.message : "Couldn't delete the chat.", "error")
                    }
                  }}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[var(--faint)] opacity-0 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
                  aria-label={`Delete ${c.title}`}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="p-3">
        {credits && store.mode === "remote" && (
          <button onClick={() => openPlans()} className="block w-full rounded-2xl bg-paper-3 p-3 text-left transition-colors hover:bg-ink/[0.14]">
            <span className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="font-medium text-ink">{credits.plan ?? (paid ? "Paid" : "Free")}</span>
              <span className="text-[var(--muted)]">{credits.left} credits left</span>
            </span>
            <span className="mt-2.5 block h-2 overflow-hidden rounded-full bg-ink/15">
              <span className="block h-full rounded-full bg-act transition-transform duration-700" style={{ transform: `translateX(${left - 100}%)` }} />
            </span>
            <span className="mt-2.5 block text-[13px] font-medium text-act">{paid ? "Your plan" : "See plans"}</span>
          </button>
        )}
        {store.mode === "local" && <p className="rounded-2xl bg-paper-3 p-3 text-[12.5px] leading-5 text-[var(--muted)]">Local mode. AI needs art.jabrod.com.</p>}
        <InstallButton className="btn-ghost mt-3 !h-9 w-full" />
        <div className="mt-3 flex items-center gap-2.5 px-1">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sky text-[13px] font-semibold uppercase text-on">{(me?.user?.name ?? "?").slice(0, 1)}</span>
          <div className="min-w-0">
            <p className="truncate text-[13px] text-ink">{me?.user?.name}</p>
            <p className="truncate text-[12px] text-[var(--faint)]">{me?.user?.email}</p>
          </div>
          {store.mode === "remote" && (
            // also signs out of jabrod.com (Jabrod sign-in is shared across products)
            <a href="/auth/sign-out?next=/studio" className="icon-btn ml-auto shrink-0" aria-label="Sign out" title="Sign out">
              <LogOut className="size-4" />
            </a>
          )}
        </div>
      </div>
    </aside>
  )
}
