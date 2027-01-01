"use client"

import { useEffect } from "react"
import Link from "next/link"
import { Menu, Plus } from "lucide-react"
import { useApp } from "@/lib/app-state"
import { chatLink } from "@/lib/go"
import { startInstall } from "@/lib/install"
import { assetsKey, keep, kept } from "@/lib/kept"
import { KIND, STUDIO_KINDS } from "@/lib/kinds"
import { pollMaking } from "@/lib/making"
import { loadSettings } from "@/lib/settings"
import { store } from "@/lib/store"
import { Stage } from "@/components/studio/Stage"
import { Viewer } from "@/components/studio/Viewer"
import { Logo, Painted } from "@/components/ui/Logo"
import { InstallButton } from "./InstallButton"
import { PlansDialog } from "./PlansDialog"
import { SettingsDialog } from "./SettingsDialog"
import { Sidebar } from "./Sidebar"
import { Toasts } from "./Toasts"

/** The studio frame: sidebar, the page, toasts. Signed-out visitors see the sign-in screen. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const me = useApp((s) => s.me)
  const meError = useApp((s) => s.meError)
  const { loadMe, loadChats, loadModels, newChat, setDrawer } = useApp.getState()

  useEffect(() => {
    startInstall()
    loadSettings()
    loadMe()
    loadModels()
  }, [loadMe, loadModels])

  useEffect(() => {
    if (!me?.signedIn) return
    loadChats()
    // Boards and the Library are ready before they're opened.
    const t = setTimeout(() => {
      if (!kept(assetsKey())) store.listAssets().then((a) => keep(assetsKey(), a)).catch(() => undefined)
      store.listBoards().then((b) => keep("boards", b)).catch(() => undefined)
    }, 1200)
    return () => clearTimeout(t)
  }, [me?.signedIn, loadChats])

  // Clips being made in chats: checked every 5 s, whichever page is open.
  useEffect(() => {
    if (!me?.signedIn) return
    const t = setInterval(pollMaking, 5000)
    return () => clearInterval(t)
  }, [me?.signedIn])

  // /studio?plans opens the plans dialog (links from JBD, emails, the website).
  useEffect(() => {
    if (!me?.signedIn) return
    const url = new URL(window.location.href)
    if (!url.searchParams.has("plans")) return
    url.searchParams.delete("plans")
    window.history.replaceState(null, "", url.pathname + url.search + url.hash)
    useApp.getState().openPlans()
  }, [me?.signedIn])

  // A plan bought in another tab shows as soon as the studio is looked at again.
  useEffect(() => {
    const seen = () => { if (document.visibilityState === "visible") loadMe() }
    document.addEventListener("visibilitychange", seen)
    return () => document.removeEventListener("visibilitychange", seen)
  }, [loadMe])

  if (meError) return <Centered title="Can't reach Jabrod" body={meError} action={<button className="btn-primary" onClick={() => loadMe()}>Try again</button>} />
  if (!me) return <Loading />
  if (!me.signedIn) return <SignIn href={me.signInUrl ?? "/sign-in?next=/studio"} />

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-paper max-md:flex-col">
      <Sidebar />
      <header className="flex h-13 shrink-0 items-center gap-1 bg-paper-2 px-2 md:hidden">
        <button className="icon-btn !size-10" onClick={() => setDrawer(true)} aria-label="Menu">
          <Menu className="size-5" />
        </button>
        <Link href="/" onClick={(e) => { newChat(); chatLink("/")(e) }} className="px-1" aria-label="Jabrod Art Studio">
          <Logo />
        </Link>
        {/* a chat puts its own buttons here */}
        <span id="bar-tools" className="ml-auto flex items-center gap-1 pr-1" />
        <Link href="/" onClick={(e) => { newChat(); chatLink("/")(e) }} className="grid size-10 place-items-center rounded-full bg-ink text-on transition-transform active:scale-90" aria-label="New chat">
          <Plus className="size-5" />
        </Link>
      </header>
      <main className="vt-page relative min-h-0 min-w-0 flex-1">{children}</main>
      <Viewer />
      <PlansDialog />
      <SettingsDialog />
      <Toasts />
    </div>
  )
}

function Loading() {
  return (
    <div className="grid h-dvh place-items-center bg-paper" aria-busy="true">
      <Painted className="h-14 animate-pulse motion-reduce:animate-none" />
    </div>
  )
}

function Centered({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="grid h-dvh place-items-center bg-paper px-6 text-center">
      <div className="max-w-md">
        <h1 className="font-display text-3xl">{title}</h1>
        <p className="mt-3 text-[15px] leading-7 text-[var(--muted)]">{body}</p>
        {action && <div className="mt-6">{action}</div>}
      </div>
    </div>
  )
}

function SignIn({ href }: { href: string }) {
  return (
    <div className="fade relative h-dvh overflow-y-auto bg-paper">
      <Stage className="h-dvh" />
      <div className="relative flex min-h-dvh flex-col justify-end gap-8 p-6 pt-28 sm:p-12 lg:flex-row lg:items-end lg:justify-between">
        <h1 data-snow="title" aria-label="Jabrod Art Studio: chat, image, video, voice" className="font-display text-[clamp(3.6rem,13vh,8.5rem)] !leading-[0.92]">
          {STUDIO_KINDS.map((k) => (
            <span key={k} className="block" aria-hidden>
              {KIND[k].label}
            </span>
          ))}
        </h1>
        <div className="relative z-[2] lg:w-80">
          <Logo large />
          <a href={href} data-snow="ledge" className="btn-primary mt-5 !h-12 w-full !text-[16px]">
            Sign in to Jabrod
          </a>
          <InstallButton className="btn-ghost mt-2 !h-11 w-full" />
          <p className="mt-4 text-[14px] text-[var(--muted)]">Free to start</p>
        </div>
      </div>
    </div>
  )
}
