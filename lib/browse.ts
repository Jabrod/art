"use client"

/**
 * The browser beside a chat. The site fetches a page and takes its scripts out (GET /api/art/page); it shows in a frame
 * with no origin of its own, so it can't reach the studio, and the only script that runs in it is ours: links open
 * here, and its parts can be picked for a message.
 */
import { useCallback, useRef, useState } from "react"
import { store } from "@/lib/store"
import { PICK } from "./pick"

/** A typed address, whole; undefined when it isn't one. */
export function addressOf(typed: string): string | undefined {
  const t = typed.trim()
  if (!t || /\s/.test(t)) return
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    if (!/\.[a-z0-9-]{2,}$/i.test(u.hostname)) return
    u.protocol = "https:"
    return u.href
  } catch {}
}

const LINKS = `addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href],area[href]");if(!a||e.defaultPrevented)return;e.preventDefault();var h=a.getAttribute("href");if(h[0]==="#"){var t=document.getElementById(decodeURIComponent(h.slice(1)));if(t)t.scrollIntoView({behavior:"smooth"});return}if(/^https?:/.test(a.href))parent.postMessage({jabrodArtifact:"web",href:a.href,apart:e.ctrlKey||e.metaKey||a.target==="_blank"},"*")});addEventListener("submit",function(e){e.preventDefault();var f=e.target;if((f.method||"get").toLowerCase()!=="get")return;try{var u=new URL(f.action);u.search=new URLSearchParams(new FormData(f)).toString();parent.postMessage({jabrodArtifact:"web",href:u.href},"*")}catch(_){}});`

/** Text that a page's own script would have faded in stays hidden without it; this shows it. */
const REVEAL = `addEventListener("DOMContentLoaded",function(){document.querySelectorAll('[style*="opacity"]').forEach(function(e){var s=e.style;if(s.opacity==="0"&&(s.transform||s.filter)){s.opacity=s.transform=s.filter=""}})});`

const quoted = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

/** The page for the frame: no script but ours can run in it. */
export function pageDoc(page: { url: string; html: string; base?: string }) {
  const nonce = crypto.randomUUID()
  const head = `<meta http-equiv="Content-Security-Policy" content="script-src 'nonce-${nonce}'; object-src 'none'; frame-src 'none'; form-action 'none'"><base href="${quoted(page.base ?? page.url)}"><script nonce="${nonce}">${LINKS}${REVEAL}${PICK()}</script>`
  const doctype = /^\s*<!doctype[^>]*>/i.exec(page.html)?.[0] ?? "<!doctype html>"
  // before anything of the page's own, so its rules hold for all of it
  return doctype + head + page.html.replace(/^\s*<!doctype[^>]*>/i, "")
}

export interface Page {
  url: string
  title?: string
  doc?: string
  error?: string
}

export interface Tab {
  id: string
  /** where it has been, and which of those it shows */
  list: Page[]
  at: number
  /** the address on its way */
  coming?: string
}
export const pageOf = (t: Tab): Page | undefined => t.list[t.at]

/** The browser's tabs. They live with the chat, so its panel can close and come back. */
export function useBrowser() {
  const [tabs, setTabs] = useState<Tab[]>([])
  const now = useRef(tabs)
  now.current = tabs
  const turn = useRef(0)
  /** the newest load of each tab; an older one that ends late is dropped */
  const last = useRef<Record<string, number>>({})

  const change = useCallback((id: string, f: (t: Tab) => Tab) => setTabs((all) => all.map((t) => (t.id === id ? f(t) : t))), [])
  const load = useCallback(async (id: string, url: string, again?: boolean) => {
    const mine = (last.current[id] = ++turn.current)
    change(id, (t) => ({ ...t, coming: url }))
    let page: Page
    try {
      const got = await store.openPage(url)
      page = { url: got.url, title: got.title, doc: pageDoc(got) }
    } catch (e) {
      page = { url, error: e instanceof Error ? e.message : "That page didn't open." }
    }
    if (mine !== last.current[id]) return
    change(id, (t) => {
      if (again && t.at >= 0) return { ...t, coming: undefined, list: t.list.map((p, i) => (i === t.at ? page : p)) }
      const list = [...t.list.slice(0, t.at + 1), page].slice(-20)
      return { ...t, coming: undefined, list, at: list.length - 1 }
    })
  }, [change])

  /** A tab for the address, or an empty one. The one already on that page, or still empty, is used first. Returns its id. */
  const open = useCallback((url?: string) => {
    const known = now.current.find((t) => (url ? pageOf(t)?.url === url || t.coming === url : !t.list.length && !t.coming))
    if (known) return known.id
    const free = now.current.find((t) => !t.list.length && !t.coming)
    const id = free?.id ?? crypto.randomUUID()
    if (!free) {
      now.current = [...now.current, { id, list: [], at: -1 }]
      setTabs(now.current)
    }
    if (url) load(id, url)
    return id
  }, [load])
  const close = useCallback((id: string) => {
    delete last.current[id]
    setTabs((all) => all.filter((t) => t.id !== id))
  }, [])

  /** One tab, to look at and to steer. */
  const tab = (id: string) => {
    const t = tabs.find((x) => x.id === id)
    if (!t) return
    const page = pageOf(t)
    const move = (by: number) => () => {
      last.current[id] = ++turn.current
      change(id, (x) => ({ ...x, coming: undefined, at: Math.max(0, Math.min(x.list.length - 1, x.at + by)) }))
    }
    return { id, page, loading: t.coming !== undefined, open: (url: string) => load(id, url), reload: () => page && load(id, page.url, true), back: t.at > 0 ? move(-1) : undefined, forward: t.at < t.list.length - 1 ? move(1) : undefined }
  }
  return { tabs, open, close, tab }
}
export type Browser = ReturnType<typeof useBrowser>
export type BrowserTab = NonNullable<ReturnType<Browser["tab"]>>
