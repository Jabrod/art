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

const LINKS = `addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href],area[href]");if(!a||e.defaultPrevented)return;e.preventDefault();var h=a.getAttribute("href");if(h[0]==="#"){var t=document.getElementById(decodeURIComponent(h.slice(1)));if(t)t.scrollIntoView({behavior:"smooth"});return}if(/^https?:/.test(a.href))parent.postMessage({jabrodArtifact:"web",href:a.href},"*")});addEventListener("submit",function(e){e.preventDefault();var f=e.target;if((f.method||"get").toLowerCase()!=="get")return;try{var u=new URL(f.action);u.search=new URLSearchParams(new FormData(f)).toString();parent.postMessage({jabrodArtifact:"web",href:u.href},"*")}catch(_){}});`

const quoted = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

/** The page for the frame: no script but ours can run in it. */
export function pageDoc(page: { url: string; html: string; base?: string }) {
  const nonce = crypto.randomUUID()
  const head = `<meta http-equiv="Content-Security-Policy" content="script-src 'nonce-${nonce}'; object-src 'none'; frame-src 'none'; form-action 'none'"><base href="${quoted(page.base ?? page.url)}"><script nonce="${nonce}">${LINKS}${PICK()}</script>`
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

/** Where the browser has been, and the page it is on. It lives with the chat, so the pane can close and come back. */
export function useBrowser() {
  const [{ list, at }, setTrail] = useState<{ list: Page[]; at: number }>({ list: [], at: -1 })
  const [loading, setLoading] = useState(false)
  const turn = useRef(0)

  const load = useCallback(async (url: string, how: "new" | "again" = "new") => {
    const mine = ++turn.current
    setLoading(true)
    let page: Page
    try {
      const got = await store.openPage(url)
      page = { url: got.url, title: got.title, doc: pageDoc(got) }
    } catch (e) {
      page = { url, error: e instanceof Error ? e.message : "That page didn't open." }
    }
    if (mine !== turn.current) return
    setLoading(false)
    setTrail((t) => (how === "again" && t.at >= 0 ? { ...t, list: t.list.map((p, i) => (i === t.at ? page : p)) } : { list: [...t.list.slice(0, t.at + 1), page].slice(-20), at: Math.min(t.at + 1, 19) }))
  }, [])
  const move = (by: number) => {
    turn.current++
    setLoading(false)
    setTrail((t) => ({ ...t, at: Math.max(0, Math.min(t.list.length - 1, t.at + by)) }))
  }
  return { page: list[at] as Page | undefined, loading, open: load, reload: () => list[at] && load(list[at].url, "again"), back: at > 0 ? () => move(-1) : undefined, forward: at < list.length - 1 ? () => move(1) : undefined }
}
export type Browser = ReturnType<typeof useBrowser>
