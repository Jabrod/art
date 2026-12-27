"use client"

/** One tab of the browser beside a chat. Any part of its page can be picked for the message being written. */
import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, ExternalLink, Globe, Loader2, RotateCw } from "lucide-react"
import { addressOf, type BrowserTab } from "@/lib/browse"
import { partFrom, type Part } from "@/lib/pick"
import { PickButton, PILL, TOOLBAR } from "./PanelBar"

export function BrowserPane({ tab, onPart, onNew }: { tab: BrowserTab; onPart?: (p: Part, of: string) => void; /** a link meant for a tab of its own */ onNew: (url: string) => void }) {
  const { page, loading } = tab
  const [typed, setTyped] = useState<string>()
  const [bad, setBad] = useState(false)
  const [picking, setPicking] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const tell = useRef({ onPart, onNew, open: tab.open, page, picking })
  tell.current = { onPart, onNew, open: tab.open, page, picking }

  useEffect(() => {
    setTyped(undefined)
    setPicking(false)
    if (!page && !loading) field.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a load that starts is no reason to
  }, [page])
  useEffect(() => {
    frame.current?.contentWindow?.postMessage(picking ? "jabrodPick" : "jabrodPickOff", "*")
  }, [picking])
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return
      const { jabrodArtifact: what, href, part, apart } = e.data ?? {}
      const now = tell.current
      const url = what === "web" && addressOf(String(href))
      if (url) (apart ? now.onNew : now.open)(url)
      if (what !== "pick" || !now.picking) return
      setPicking(false)
      const p = partFrom(part)
      if (p) now.onPart?.(p, `the web page ${now.page?.title ? `“${now.page.title}” ` : ""}at ${now.page?.url}`)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !tell.current.picking) return
      e.stopPropagation()
      setPicking(false)
    }
    window.addEventListener("message", heard)
    window.addEventListener("keydown", esc, true)
    return () => {
      window.removeEventListener("message", heard)
      window.removeEventListener("keydown", esc, true)
    }
  }, [])

  const address = page?.url.replace(/^https:\/\//, "").replace(/\/$/, "") ?? ""
  const host = address.split("/")[0]
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        className={TOOLBAR}
        onSubmit={(e) => {
          e.preventDefault()
          const url = addressOf(typed ?? page?.url ?? "")
          setBad(!url)
          if (!url) return
          field.current?.blur()
          tab.open(url)
        }}
      >
        <button type="button" className="icon-btn" disabled={!tab.back} onClick={tab.back} aria-label="Back" title="Back"><ArrowLeft className="size-4" /></button>
        <button type="button" className="icon-btn" disabled={!tab.forward} onClick={tab.forward} aria-label="Forward" title="Forward"><ArrowRight className="size-4" /></button>
        <button type="button" className="icon-btn" disabled={!page || loading} onClick={tab.reload} aria-label="Reload" title="Reload">{loading ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}</button>
        <div className={`${PILL} group/pill focus-within:border-blue ${bad ? "!border-act" : ""}`}>
          {/* the site stands out from the rest of the address, until it is being typed */}
          {typed === undefined && address && (
            <span aria-hidden className="pointer-events-none absolute inset-x-8 truncate text-center group-focus-within/pill:hidden">
              {host}
              <span className="text-[var(--faint)]">{address.slice(host.length)}</span>
            </span>
          )}
          <input
            ref={field}
            value={typed ?? address}
            onChange={(e) => {
              setTyped(e.target.value)
              setBad(false)
            }}
            onFocus={(e) => e.target.select()}
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Web address"
            aria-invalid={bad}
            placeholder="Web address"
            className={`h-full w-full min-w-0 bg-transparent px-8 text-center text-inherit placeholder:text-[var(--faint)] focus:text-left ${typed === undefined && address ? "text-transparent focus:text-ink" : ""}`}
          />
          {page && (
            <a className="icon-btn absolute right-0.5 !size-7" href={page.url} target="_blank" rel="noreferrer noopener" aria-label="Open in a new browser tab" title="Open in a new browser tab"><ExternalLink className="size-3.5" /></a>
          )}
        </div>
        {onPart && <PickButton on={picking} disabled={!page?.doc} onClick={() => setPicking((p) => !p)} />}
      </form>
      {bad && <p role="alert" className="shrink-0 px-5 py-3 text-[13.5px] text-act">Type a web address, like jabrod.com.</p>}
      {page?.doc ? (
        <iframe key={page.doc} ref={frame} title={page.title || page.url} srcDoc={page.doc} sandbox="allow-scripts" referrerPolicy="no-referrer" className={`min-h-0 w-full flex-1 border-0 bg-white transition-opacity duration-200 ${loading ? "opacity-60" : ""}`} />
      ) : page?.error ? (
        <div role="alert" className="grid flex-1 place-content-center justify-items-center gap-4 p-6 text-center">
          <p className="text-[15px] text-ink">{page.error}</p>
          <a className="btn-ghost" href={page.url} target="_blank" rel="noreferrer noopener"><ExternalLink className="size-4" /> Open in a new tab</a>
        </div>
      ) : (
        <div className="grid flex-1 place-content-center text-ink/20">{loading ? <Loader2 className="size-6 animate-spin text-ink/60" role="status" aria-label="Opening" /> : <Globe className="size-20" strokeWidth={1} />}</div>
      )}
    </div>
  )
}
