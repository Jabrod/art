"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AudioLines, Clapperboard, Image as ImageIcon, Library, LayoutGrid, Plus, Scissors, PanelLeftClose, PanelLeftOpen, Pencil, Search, Trash2 } from "lucide-react"
import { chatLink, goToChat } from "@/lib/go"
import { useApp } from "@/lib/app-state"
import { InstallButton } from "./InstallButton"
import { UserMenu } from "./UserMenu"
import { findChats } from "@/lib/find-chats"
import { store, type Chat } from "@/lib/store"
import { dropChat, loadChat } from "@/lib/kept"
import { morph, usePresence } from "@/lib/motion"
import { isPaid } from "@/lib/maker"
import { useMaking } from "@/lib/making"
import { Resizer } from "@/components/ui/Resizer"
import { Logo } from "@/components/ui/Logo"
import { Close } from "@/components/ui/Close"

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
        <Panel className="vt-sidebar relative w-[clamp(200px,var(--w-sidebar,264px),min(420px,34vw))] max-md:hidden" onClose={() => morph(() => setSidebar(false))} />
      ) : (
        <div className="vt-sidebar flex w-14 shrink-0 flex-col items-center gap-2 bg-paper-2 py-2.5 max-md:hidden">
          <button onClick={() => morph(() => setSidebar(true))} className="icon-btn" aria-label="Open sidebar" title="Open sidebar">
            <PanelLeftOpen className="size-4" />
          </button>
          <Link href="/" onClick={(e) => { newChat(); chatLink("/")(e) }} className="grid size-9 place-items-center rounded-xl bg-ink text-on transition-transform active:scale-90" aria-label="New chat" title="New chat">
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
          <div className="mt-auto"><UserMenu rail /></div>
        </div>
      )}
    </>
  )
}

const isAt = (pathname: string, href: string) => pathname.startsWith(href) || (href === "/boards" && pathname.startsWith("/b/"))

function Panel({ className, onClose, drawer }: { className: string; onClose: () => void; drawer?: boolean }) {
  const pathname = usePathname()
  const me = useApp((s) => s.me)
  const chats = useApp((s) => s.chats)
  const { newChat, openPlans, setDrawer } = useApp.getState()
  const [q, setQ] = useState("")
  const [searching, setSearching] = useState(false)
  /** what the server found, by words inside messages too */
  const [found, setFound] = useState<{ q: string; chats: Chat[] } | null>(null)
  const words = searching ? q.trim() : ""
  const router = useRouter()

  useEffect(() => {
    if (words.length < 2) return
    let live = true
    const t = setTimeout(() => {
      store.listChats({ q: words }).then(
        (chats) => live && setFound({ q: words, chats }),
        // titles still match
        () => live && setFound({ q: words, chats: [] }),
      )
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [words])
  const gone = useCallback((id: string) => setFound((f) => f && { ...f, chats: f.chats.filter((c) => c.id !== id) }), [])

  const groups = useMemo(() => {
    const day = groupByDay(chats)
    const list = findChats(chats, words, found)
    const out: { label: string; items: typeof chats }[] = []
    for (const c of list) {
      const label = day(c.updatedAt)
      const g = out.find((x) => x.label === label)
      if (g) g.items.push(c)
      else out.push({ label, items: [c] })
    }
    return out
  }, [chats, words, found])

  const at = NAV.findIndex((n) => isAt(pathname, n.href))
  const credits = me?.credits
  const left = credits && credits.limit > 0 ? Math.max(0, Math.min(100, (credits.left / credits.limit) * 100)) : 0
  const paid = isPaid(credits)

  return (
    <aside className={`flex shrink-0 flex-col bg-paper-2 ${className}`}>
      {!drawer && <Resizer name="sidebar" label="Sidebar width" side="right" min={200} onShut={onClose} />}
      <div className="flex h-13 shrink-0 items-center justify-between px-4">
        <Link href="/" onClick={chatLink("/")} aria-label="Jabrod Art Studio">
          <Logo />
        </Link>
        <div className="flex items-center">
          <button onClick={() => {
              setQ("")
              setSearching((s) => !s)
            }} className="icon-btn" aria-label="Search chats" title="Search chats" aria-expanded={searching}>
            <Search className="size-4" />
          </button>
          {drawer ? (
            <Close small label="Close sidebar" className="ml-1.5" onClick={onClose} />
          ) : (
            <button onClick={onClose} className="icon-btn" aria-label="Close sidebar" title="Close sidebar">
              <PanelLeftClose className="size-4" />
            </button>
          )}
        </div>
      </div>

      {searching && (
        <div className="rise relative px-3 pb-2">
          {q && <Close small label="Clear search" className="!absolute right-4 top-1" onClick={() => setQ("")} />}
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              // Enter opens the first chat found
              if (e.key === "Enter" && !e.nativeEvent.isComposing && words && groups[0]) {
                const to = `/c/${groups[0].items[0].id}`
                if (!goToChat(to)) router.push(to)
                setDrawer(false)
              }
              if (e.key !== "Escape") return
              e.stopPropagation()
              if (q) setQ("")
              else setSearching(false)
            }}
            placeholder="Search chats" aria-label="Search chats" className="field h-9 w-full pr-9 text-sm" />
        </div>
      )}

      <div className="px-3 pb-3 pt-1">
        <Link
          href="/"
          onClick={(e) => {
            newChat()
            setDrawer(false)
            chatLink("/")(e)
          }}
          className="flex h-10 w-full items-center gap-3 rounded-xl bg-ink px-3 text-[14px] font-semibold text-on transition-[background-color,transform] hover:bg-white active:scale-[0.98]"
        >
          <Plus className="size-[18px]" /> New chat
        </Link>
      </div>
      {/* The pages scroll away with the chats, so on a short screen the chats still get the room. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 scroll-thin" aria-busy={words.length > 1 && found?.q !== words}>
        {!words && (
          <nav className="relative mb-4 space-y-0.5" aria-label="Studio">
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
        )}
        {words && groups.length === 0 && (words.length < 2 || found?.q === words) && <p className="px-3 pt-2 text-[13.5px] text-[var(--muted)]" role="status">No chats found</p>}
        {groups.map((g) => (
          <div key={g.label} className="mb-3">
            <p className="label px-3 pb-1 pt-2">{g.label}</p>
            {g.items.map((c) => (
              <ChatRow key={c.id} chat={c} on={pathname === `/c/${c.id}`} onGone={gone} />
            ))}
          </div>
        ))}
      </div>

      <div className="p-3">
        {credits && store.mode === "remote" && (
          <button onClick={() => openPlans()} className="block w-full rounded-2xl bg-paper-3 p-3 text-left transition-colors hover:bg-ink/[0.14]">
            <span className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="min-w-0 truncate text-[var(--muted)]"><span className="mr-1.5 font-medium text-ink">{credits.plan ?? (paid ? "Paid" : "Free")}</span> {credits.left} credits left</span>
              <span className="shrink-0 font-medium text-act">{paid ? "Your plan" : "See plans"}</span>
            </span>
            <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-ink/15">
              <span className="block h-full rounded-full bg-act transition-transform duration-700" style={{ transform: `translateX(${left - 100}%)` }} />
            </span>
          </button>
        )}
        {store.mode === "local" && <p className="rounded-2xl bg-paper-3 p-3 text-[12.5px] leading-5 text-[var(--muted)]">Local mode. AI needs art.jabrod.com.</p>}
        <div className="mt-2 flex items-center gap-1">
          <div className="min-w-0 flex-1"><UserMenu /></div>
          <InstallButton small className="icon-btn shrink-0" />
        </div>
      </div>
    </aside>
  )
}

/** One chat: its link, and on hover, focus or touch a pencil and a bin. */
function ChatRow({ chat: c, on, onGone }: { chat: Chat; on: boolean; onGone: (id: string) => void }) {
  const router = useRouter()
  const { removeChat, patchChat, toast, newChat } = useApp.getState()
  const [name, setName] = useState<string | null>(null)
  const row = useRef<HTMLDivElement>(null)

  /** `back` puts the focus on the chat again, when the keyboard ended it */
  const end = (back?: boolean) => {
    setName(null)
    if (back) requestAnimationFrame(() => row.current?.querySelector("a")?.focus())
  }
  const save = async (back?: boolean) => {
    if (name === null) return
    const title = name.replace(/\s+/g, " ").trim()
    end(back)
    if (!title || title === c.title) return
    patchChat(c.id, { title })
    try {
      await store.updateChat(c.id, { title })
    } catch (e) {
      patchChat(c.id, { title: c.title })
      toast(e instanceof Error ? e.message : "Couldn't rename the chat.", "error")
    }
  }
  const remove = async () => {
    if (!confirm(`Delete "${c.title}"? Its messages are deleted too.`)) return
    try {
      await store.deleteChat(c.id)
      removeChat(c.id)
      onGone(c.id)
      dropChat(c.id)
      useMaking.getState().forget(c.id)
      localStorage.removeItem(`jabrod-art:edits:${c.id}`)
      if (on) {
        newChat()
        if (!goToChat("/")) router.push("/")
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't delete the chat.", "error")
    }
  }

  if (name !== null)
    return (
      <input
        autoFocus
        value={name}
        maxLength={120}
        aria-label={`New name for ${c.title}`}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => save()}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === "Enter") save(true)
          if (e.key === "Escape") {
            e.stopPropagation()
            end(true)
          }
        }}
        className="field h-9 w-full text-[13.5px]"
      />
    )

  const button = "rounded-lg p-1.5 text-[var(--faint)] transition-colors hover:bg-ink/10 hover:text-ink"
  return (
    <div ref={row} className="group relative">
      <Link href={`/c/${c.id}`} onClick={chatLink(`/c/${c.id}`)} title={c.title} onPointerEnter={() => loadChat(c.id).catch(() => undefined)} className={`block truncate rounded-xl py-2 pl-3 pr-3 text-[13.5px] transition-colors group-focus-within:pr-[66px] group-hover:pr-[66px] pointer-coarse:pr-[66px] ${on ? "bg-paper-3 font-medium text-ink" : "text-ink/85 hover:bg-ink/[0.07] hover:text-ink"}`}>
        {c.title}
      </Link>
      <span className="absolute right-1.5 top-1/2 flex -translate-y-1/2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
        <button type="button" onClick={() => setName(c.title)} className={button} aria-label={`Rename ${c.title}`} title="Rename">
          <Pencil className="size-3.5" />
        </button>
        <button type="button" onClick={remove} className={button} aria-label={`Delete ${c.title}`} title="Delete">
          <Trash2 className="size-3.5" />
        </button>
      </span>
    </div>
  )
}
