"use client"

/** Web pages beside a chat, with an address bar. Any part of a page can be picked for the message being written. */
import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, ExternalLink, Globe, Loader2, RotateCw, SquareDashedMousePointer } from "lucide-react"
import { addressOf, type Browser } from "@/lib/browse"
import { partFrom, type Part } from "@/lib/pick"

export function BrowserPane({ browser, onPart }: { browser: Browser; onPart?: (p: Part, of: string) => void }) {
  const { page, loading } = browser
  const [typed, setTyped] = useState<string>()
  const [bad, setBad] = useState(false)
  const [picking, setPicking] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const tell = useRef({ onPart, open: browser.open, page, picking })
  tell.current = { onPart, open: browser.open, page, picking }

  useEffect(() => {
    setTyped(undefined)
    setPicking(false)
    if (!page) field.current?.focus()
  }, [page])
  useEffect(() => {
    frame.current?.contentWindow?.postMessage(picking ? "jabrodPick" : "jabrodPickOff", "*")
  }, [picking])
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return
      const { jabrodArtifact: what, href, part } = e.data ?? {}
      const now = tell.current
      if (what === "web" && addressOf(String(href))) now.open(addressOf(String(href))!)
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        className="flex h-12 shrink-0 items-center gap-0.5 border-b border-[var(--line)] px-2"
        onSubmit={(e) => {
          e.preventDefault()
          const url = addressOf(typed ?? page?.url ?? "")
          setBad(!url)
          if (!url) return
          field.current?.blur()
          browser.open(url)
        }}
      >
        <button type="button" className="icon-btn" disabled={!browser.back} onClick={browser.back} aria-label="Back" title="Back"><ArrowLeft className="size-4" /></button>
        <button type="button" className="icon-btn max-sm:hidden" disabled={!browser.forward} onClick={browser.forward} aria-label="Forward" title="Forward"><ArrowRight className="size-4" /></button>
        <button type="button" className="icon-btn" disabled={!page || loading} onClick={browser.reload} aria-label="Reload" title="Reload">{loading ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}</button>
        <input
          ref={field}
          value={typed ?? page?.url.replace(/^https:\/\//, "").replace(/\/$/, "") ?? ""}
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
          className="mx-1 h-8 min-w-0 flex-1 rounded-full bg-paper px-3.5 text-[13.5px] text-ink placeholder:text-[var(--faint)] aria-invalid:shadow-[inset_0_0_0_1.5px_var(--color-act)]"
        />
        {onPart && page?.doc && (
          <button type="button" className={`icon-btn ${picking ? "!bg-blue !text-black" : ""}`} aria-pressed={picking} onClick={() => setPicking((p) => !p)} aria-label="Select a part for your message" title="Select a part for your message"><SquareDashedMousePointer className="size-4" /></button>
        )}
        {page && (
          <a className="icon-btn" href={page.url} target="_blank" rel="noreferrer noopener" aria-label="Open in a new tab" title="Open in a new tab"><ExternalLink className="size-4" /></a>
        )}
      </form>
      {bad ? (
        <p role="alert" className="shrink-0 px-5 py-3 text-[13.5px] text-act">Type a web address, like jabrod.com.</p>
      ) : null}
      {page?.doc ? (
        <iframe key={page.doc} ref={frame} title={page.title || page.url} srcDoc={page.doc} sandbox="allow-scripts" referrerPolicy="no-referrer" className={`min-h-0 w-full flex-1 border-0 bg-white transition-opacity duration-200 ${loading ? "opacity-60" : ""}`} />
      ) : page?.error ? (
        <div role="alert" className="grid flex-1 place-content-center justify-items-center gap-4 p-6 text-center">
          <p className="text-[15px] text-ink">{page.error}</p>
          <a className="btn-ghost" href={page.url} target="_blank" rel="noreferrer noopener"><ExternalLink className="size-4" /> Open in a new tab</a>
        </div>
      ) : (
        <div className="grid flex-1 place-content-center text-ink/20"><Globe className="size-20" strokeWidth={1} /></div>
      )}
    </div>
  )
}
